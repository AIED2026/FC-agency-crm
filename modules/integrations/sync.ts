import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { integrationConfig } from "@/lib/server/env";
import { addDays, todayIn } from "@/lib/utilities/format";
import type { Json } from "@/types/database";
import { googleAdsAdapter } from "./google-ads/client";
import { metaAdsAdapter } from "./meta-ads/client";
import { ReauthorizationRequired, type AdProvider, type AdProviderAdapter, type StoredSecret } from "./types";

export type SyncTrigger = "cron" | "manual" | "connect";
export type SyncResult = { runId: string | null; status: "succeeded" | "partial" | "failed" | "skipped"; accounts: number; rows: number; error?: string };

const OBJECT_BATCH = 500;
const METRIC_BATCH = 1000;
/** First sync backfills this many days; later syncs re-read a window, since platforms restate recent days. */
const BACKFILL_DAYS = 30;
const REFRESH_DAYS = 7;

export const adapters: Record<AdProvider, AdProviderAdapter> = {
  google_ads: googleAdsAdapter,
  meta_ads: metaAdsAdapter,
};

export function isProviderConfigured(provider: AdProvider) {
  return provider === "google_ads" ? integrationConfig.isGoogleAdsConfigured() : integrationConfig.isMetaAdsConfigured();
}

function chunks<T>(items: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Syncs one integration: discovers ad accounts, then refreshes objects and
 * daily metrics account by account (least recently synced first) until done
 * or out of time. Accounts are never mapped to projects here: that stays an
 * explicit decision by agency staff.
 */
export async function syncIntegration(
  integrationId: string,
  { trigger, triggeredBy = null, budgetMs = 240_000 }: { trigger: SyncTrigger; triggeredBy?: string | null; budgetMs?: number },
): Promise<SyncResult> {
  const admin = createAdminClient();
  const deadline = Date.now() + budgetMs;

  const { data: integration } = await admin
    .from("integrations")
    .select("id, organization_id, provider, expires_at, secret_ref")
    .eq("id", integrationId)
    .maybeSingle();
  if (!integration || (integration.provider !== "google_ads" && integration.provider !== "meta_ads")) {
    return { runId: null, status: "skipped", accounts: 0, rows: 0, error: "not an advertising integration" };
  }
  const provider = integration.provider;
  if (!isProviderConfigured(provider)) {
    return { runId: null, status: "skipped", accounts: 0, rows: 0, error: `${provider} is not configured on the server` };
  }

  const { data: run, error: runError } = await admin
    .from("ad_sync_runs")
    .insert({ organization_id: integration.organization_id, integration_id: integration.id, trigger, triggered_by: triggeredBy })
    .select("id")
    .single();
  if (runError) throw new Error(`could not start sync run: ${runError.message}`);

  let accounts = 0;
  let rows = 0;
  const failures: string[] = [];
  let outOfTime = false;

  const finish = async (status: SyncResult["status"], error?: string): Promise<SyncResult> => {
    await admin
      .from("ad_sync_runs")
      .update({ status: status === "skipped" ? "failed" : status, accounts_synced: accounts, rows_upserted: rows, error: error ?? null, finished_at: new Date().toISOString() })
      .eq("id", run.id);
    return { runId: run.id, status, accounts, rows, error };
  };

  try {
    if (provider === "meta_ads" && integration.expires_at && new Date(integration.expires_at).getTime() < Date.now()) {
      throw new ReauthorizationRequired("The Meta access token has expired");
    }
    const { data: rawSecret, error: secretError } = await admin.rpc("get_integration_secret", { p_integration_id: integration.id });
    if (secretError) throw new Error(`could not read credentials: ${secretError.message}`);
    if (!rawSecret) throw new ReauthorizationRequired("No credentials are stored for this integration");
    const adapter = adapters[provider];
    const token = await adapter.accessToken(JSON.parse(rawSecret) as StoredSecret);

    const discovered = await adapter.discoverAccounts(token);
    if (discovered.length) {
      const { error } = await admin.from("ad_accounts").upsert(
        discovered.map((a) => ({
          organization_id: integration.organization_id,
          integration_id: integration.id,
          provider,
          external_account_id: a.externalAccountId,
          account_name: a.name,
          currency: a.currency,
          timezone: a.timezone,
          account_status: a.status,
          metadata: a.metadata as Json,
        })),
        { onConflict: "integration_id,external_account_id" },
      );
      if (error) throw new Error(`could not save ad accounts: ${error.message}`);
    }

    await admin
      .from("integrations")
      .update({ connection_status: "connected", last_verified_at: new Date().toISOString(), last_error: null })
      .eq("id", integration.id);

    const { data: stored } = await admin
      .from("ad_accounts")
      .select("id, external_account_id, currency, timezone, metadata, last_synced_at")
      .eq("integration_id", integration.id)
      .order("last_synced_at", { ascending: true, nullsFirst: true });

    for (const account of stored ?? []) {
      if (Date.now() > deadline) {
        outOfTime = true;
        break;
      }
      const ref = {
        externalAccountId: account.external_account_id,
        currency: account.currency,
        metadata: (account.metadata ?? {}) as Record<string, unknown>,
      };
      try {
        const until = todayIn(account.timezone ?? "UTC");
        const since = addDays(until, -(account.last_synced_at ? REFRESH_DAYS : BACKFILL_DAYS) + 1);

        const objects = await adapter.fetchObjects(token, ref);
        for (const batch of chunks(objects, OBJECT_BATCH)) {
          const { error } = await admin.rpc("ingest_ad_objects", { p_ad_account_id: account.id, p_objects: batch as unknown as Json });
          if (error) throw new Error(error.message);
        }
        const metrics = await adapter.fetchMetrics(token, ref, { since, until });
        for (const batch of chunks(metrics, METRIC_BATCH)) {
          const { data, error } = await admin.rpc("ingest_daily_metrics", { p_ad_account_id: account.id, p_rows: batch as unknown as Json });
          if (error) throw new Error(error.message);
          rows += data ?? 0;
        }
        if (!metrics.length) {
          await admin.from("ad_accounts").update({ last_synced_at: new Date().toISOString() }).eq("id", account.id);
        }
        accounts++;
      } catch (e) {
        if (e instanceof ReauthorizationRequired) throw e;
        failures.push(`${account.external_account_id}: ${message(e)}`);
      }
    }

    if (failures.length && accounts === 0) return await finish("failed", failures.join("; ").slice(0, 2000));
    if (failures.length || outOfTime) {
      const note = [...failures, ...(outOfTime ? ["time budget reached; remaining accounts sync next run"] : [])];
      return await finish("partial", note.join("; ").slice(0, 2000));
    }
    return await finish("succeeded");
  } catch (e) {
    const reauth = e instanceof ReauthorizationRequired;
    await admin.rpc("record_integration_error", {
      p_integration_id: integration.id,
      p_error: reauth ? `Reconnect required: ${message(e)}` : message(e),
      p_status: reauth ? "needs_reauthorization" : "error",
    });
    return await finish("failed", message(e));
  }
}

/** Cron entry point: syncs every connected ads integration, stalest first, within the time budget. */
export async function syncDueIntegrations({ budgetMs = 270_000 } = {}) {
  const admin = createAdminClient();
  const deadline = Date.now() + budgetMs;
  const { data: integrations } = await admin
    .from("integrations")
    .select("id, provider")
    .in("provider", ["google_ads", "meta_ads"])
    .in("connection_status", ["connected", "error"])
    .not("secret_ref", "is", null)
    .order("last_verified_at", { ascending: true, nullsFirst: true });

  const results: (SyncResult & { integrationId: string })[] = [];
  for (const integration of integrations ?? []) {
    const remaining = deadline - Date.now();
    if (remaining < 20_000) break;
    // Skip an integration that already has a run in progress (e.g. a manual "Sync now").
    const { count } = await admin
      .from("ad_sync_runs")
      .select("id", { count: "exact", head: true })
      .eq("integration_id", integration.id)
      .eq("status", "running")
      .gte("started_at", new Date(Date.now() - 30 * 60_000).toISOString());
    if (count) continue;
    results.push({ integrationId: integration.id, ...(await syncIntegration(integration.id, { trigger: "cron", budgetMs: remaining - 10_000 })) });
  }
  return results;
}
