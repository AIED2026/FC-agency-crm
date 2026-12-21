import { getProjectContext } from "@/modules/projects/queries";
import { mapAdAccount, unmapAdAccount } from "@/modules/projects/actions";
import { createClient } from "@/lib/supabase/server";
import { summarizeMetrics } from "@/modules/analytics/ad-metrics";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/dashboard/page-header";
import { addDays, formatDateTime, formatMoney, todayIn } from "@/lib/utilities/format";

const PROVIDER_LABEL = { google_ads: "Google Ads", meta_ads: "Meta Ads" } as const;

export default async function ProjectAdsPage({ params }: PageProps<"/projects/[projectId]/ads">) {
  const { projectId } = await params;
  const { can, session } = await getProjectContext(projectId);
  if (!can.viewAds) {
    return <EmptyState title="No advertising access">Ask an agency administrator to grant you ads access on this project.</EmptyState>;
  }
  const supabase = await createClient();
  const tz = session.organization.timezone;
  const today = todayIn(tz);
  const since = addDays(today, -29);

  const { data: mappings } = await supabase
    .from("project_ad_accounts")
    .select("id, ad_account:ad_accounts(id, provider, external_account_id, account_name, currency, last_synced_at)")
    .eq("project_id", projectId);
  const accounts = (mappings ?? []).filter((m) => m.ad_account);
  const accountIds = accounts.map((m) => m.ad_account!.id);

  const [{ data: metrics }, { data: available }] = await Promise.all([
    accountIds.length
      ? supabase.from("daily_ad_metrics")
          .select("ad_account_id, impressions, clicks, spend, conversions, conversion_value")
          .in("ad_account_id", accountIds).eq("entity_level", "account").gte("metric_date", since).lte("metric_date", today)
      : Promise.resolve({ data: [] }),
    can.grantAds
      ? supabase.from("ad_accounts").select("id, provider, account_name, external_account_id").order("account_name")
      : Promise.resolve({ data: [] }),
  ]);
  const unmapped = (available ?? []).filter((a) => !accountIds.includes(a.id));

  return (
    <div className="grid gap-6">
      <p className="text-sm text-muted-foreground">Last 30 days · read-only data synced from the ad platforms.</p>
      {accounts.length === 0 && (
        <EmptyState title="No ad accounts mapped to this project">
          {can.grantAds ? "Map an account below. Accounts are never shared with projects automatically." : "An agency administrator needs to map one."}
        </EmptyState>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {accounts.map(({ id: mappingId, ad_account: a }) => {
          const t = summarizeMetrics((metrics ?? []).filter((m) => m.ad_account_id === a!.id));
          const currency = a!.currency ?? session.organization.currency;
          return (
            <Card key={mappingId}>
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle>{a!.account_name ?? a!.external_account_id}</CardTitle>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {a!.external_account_id} · last synced {formatDateTime(a!.last_synced_at, tz)}
                    </p>
                  </div>
                  <Badge tone={a!.provider === "google_ads" ? "blue" : "violet"}>{PROVIDER_LABEL[a!.provider]}</Badge>
                </div>
              </CardHeader>
              <CardContent>
                <dl className="grid grid-cols-3 gap-3 text-sm">
                  <Metric label="Spend" value={formatMoney(t.spend, currency)} />
                  <Metric label="Impressions" value={t.impressions.toLocaleString()} />
                  <Metric label="Clicks" value={t.clicks.toLocaleString()} />
                  <Metric label="CTR" value={t.ctr == null ? "—" : `${(t.ctr * 100).toFixed(2)}%`} />
                  <Metric label="Conversions" value={t.conversions.toLocaleString(undefined, { maximumFractionDigits: 1 })} />
                  <Metric label="ROAS" value={t.roas == null ? "—" : `${t.roas.toFixed(2)}×`} />
                </dl>
                {can.grantAds && (
                  <form action={unmapAdAccount.bind(null, mappingId, projectId)} className="mt-4">
                    <Button size="sm" variant="ghost" className="px-0 text-muted-foreground hover:text-destructive">Unmap from project</Button>
                  </form>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
      {can.grantAds && (
        <Card className="max-w-xl">
          <CardHeader><CardTitle>Map an ad account</CardTitle></CardHeader>
          <CardContent>
            {unmapped.length === 0 ? (
              <p className="text-sm text-muted-foreground">No other ad accounts are available. Connect Google Ads or Meta in Settings.</p>
            ) : (
              <form action={mapAdAccount} className="flex gap-2">
                <input type="hidden" name="project_id" value={projectId} />
                <Select name="ad_account_id" required defaultValue="" aria-label="Ad account">
                  <option value="" disabled>Select an account</option>
                  {unmapped.map((a) => (
                    <option key={a.id} value={a.id}>{PROVIDER_LABEL[a.provider]} · {a.account_name ?? a.external_account_id}</option>
                  ))}
                </Select>
                <Button>Map</Button>
              </form>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
