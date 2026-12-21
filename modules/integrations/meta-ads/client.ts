import "server-only";
import { integrationConfig } from "@/lib/server/env";
import { hmacSha256Hex } from "@/lib/encryption/signing";
import { ProviderError, ReauthorizationRequired, type AdProviderAdapter, type MetricInput, type StoredSecret } from "../types";
import { mapAccounts, mapInsights, mapMetaObjects, type MetaAccount, type MetaInsight, type MetaObject } from "./mappers";

export const META_SCOPES = ["ads_read", "business_management"];

const graph = (path: string) => `https://graph.facebook.com/${integrationConfig.metaAds().apiVersion}/${path}`;

export function metaAuthUrl(redirectUri: string, state: string) {
  const { appId, apiVersion } = integrationConfig.metaAds();
  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri,
    state,
    response_type: "code",
    scope: META_SCOPES.join(","),
  });
  return `https://www.facebook.com/${apiVersion}/dialog/oauth?${params}`;
}

type GraphError = { error?: { message?: string; code?: number; error_subcode?: number; type?: string } };

async function graphGet<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  const json = (await res.json().catch(() => ({}))) as T & GraphError;
  if (!res.ok || json.error) {
    const err = json.error ?? {};
    // 190 = invalid/expired token; 102 = session; 10/200-299 = permission revoked.
    if (err.code === 190 || err.code === 102 || (err.code !== undefined && err.code >= 200 && err.code < 300) || err.code === 10) {
      throw new ReauthorizationRequired(`Meta: ${err.message ?? "access token is no longer valid"}`);
    }
    // 4, 17, 32, 613 and 80000-range codes are rate limits.
    const rateLimited = [4, 17, 32, 613].includes(err.code ?? 0) || (err.code ?? 0) >= 80000;
    throw new ProviderError(`Meta Graph API: ${err.message ?? `HTTP ${res.status}`}`, res.status, rateLimited || res.status >= 500);
  }
  return json;
}

/** Every Graph call made with a user token carries appsecret_proof. */
function withAuth(url: string, token: string) {
  const u = new URL(url);
  u.searchParams.set("access_token", token);
  u.searchParams.set("appsecret_proof", hmacSha256Hex(integrationConfig.metaAds().appSecret, token));
  return u.toString();
}

async function paginate<T>(firstUrl: string, token: string, maxPages = 50): Promise<T[]> {
  const out: T[] = [];
  let next: string | undefined = withAuth(firstUrl, token);
  for (let i = 0; next && i < maxPages; i++) {
    const page: { data?: T[]; paging?: { next?: string } } = await graphGet(next);
    out.push(...(page.data ?? []));
    // paging.next already carries the access token; re-sign it in case it lacks the proof.
    next = page.paging?.next ? withAuth(page.paging.next, token) : undefined;
  }
  return out;
}

/** code -> short-lived token -> long-lived (about 60 day) user token. */
export async function exchangeMetaCode(code: string, redirectUri: string) {
  const { appId, appSecret } = integrationConfig.metaAds();
  const short = await graphGet<{ access_token: string }>(
    graph(`oauth/access_token?${new URLSearchParams({ client_id: appId, client_secret: appSecret, redirect_uri: redirectUri, code })}`),
  );
  const long = await graphGet<{ access_token: string; expires_in?: number }>(
    graph(`oauth/access_token?${new URLSearchParams({
      grant_type: "fb_exchange_token", client_id: appId, client_secret: appSecret, fb_exchange_token: short.access_token,
    })}`),
  );
  const perms = await graphGet<{ data?: { permission: string; status: string }[] }>(withAuth(graph("me/permissions"), long.access_token));
  const granted = (perms.data ?? []).filter((p) => p.status === "granted").map((p) => p.permission);
  if (!granted.includes("ads_read")) throw new ProviderError("The ads_read permission was not granted. Connect again and allow it.");
  return {
    accessToken: long.access_token,
    expiresAt: long.expires_in ? new Date(Date.now() + long.expires_in * 1000).toISOString() : null,
    scopes: granted,
  };
}

const actPath = (account: { metadata: Record<string, unknown>; externalAccountId: string }) =>
  String(account.metadata.act_id ?? `act_${account.externalAccountId}`);

export const metaAdsAdapter: AdProviderAdapter = {
  provider: "meta_ads",

  async accessToken(secret: StoredSecret) {
    // Meta has no refresh token for user tokens: when it expires, a person reconnects.
    if (!secret.access_token) throw new ReauthorizationRequired("No Meta access token is stored");
    return secret.access_token;
  },

  async discoverAccounts(token) {
    const accounts = await paginate<MetaAccount>(
      graph("me/adaccounts?fields=id,account_id,name,currency,timezone_name,account_status,business{id,name}&limit=200"),
      token,
    );
    return mapAccounts(accounts);
  },

  async fetchObjects(token, account) {
    const act = actPath(account);
    const [campaigns, adSets, ads] = await Promise.all([
      paginate<MetaObject>(graph(`${act}/campaigns?fields=id,name,effective_status,objective&limit=500`), token),
      paginate<MetaObject>(graph(`${act}/adsets?fields=id,name,effective_status,campaign_id&limit=500`), token),
      paginate<MetaObject>(graph(`${act}/ads?fields=id,name,effective_status,adset_id&limit=500`), token),
    ]);
    return mapMetaObjects(campaigns, adSets, ads);
  },

  async fetchMetrics(token, account, range) {
    const { conversionActionTypes } = integrationConfig.metaAds();
    const act = actPath(account);
    const out: MetricInput[] = [];
    const levels = [
      ["account", "account", ""],
      ["campaign", "campaign", "campaign_id,"],
      ["adset", "ad_set", "adset_id,"],
    ] as const;
    for (const [apiLevel, level, idField] of levels) {
      const params = new URLSearchParams({
        level: apiLevel,
        time_increment: "1",
        time_range: JSON.stringify({ since: range.since, until: range.until }),
        fields: `${idField}date_start,impressions,reach,clicks,spend,actions,action_values`,
        limit: "500",
      });
      const rows = await paginate<MetaInsight>(graph(`${act}/insights?${params}`), token, 200);
      out.push(...mapInsights(rows, level, account.currency, conversionActionTypes));
    }
    return out;
  },
};
