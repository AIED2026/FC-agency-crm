import Link from "next/link";
import { getProjectContext } from "@/modules/projects/queries";
import { mapAdAccount, unmapAdAccount } from "@/modules/projects/actions";
import { createClient } from "@/lib/supabase/server";
import { summarizeMetrics } from "@/modules/analytics/ad-metrics";
import { resolvePeriod } from "@/modules/reports/period";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/dashboard/page-header";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DailyChart } from "@/components/charts/daily-chart";
import { PeriodPicker } from "@/components/reports/period-picker";
import { StatTile } from "@/components/reports/stat-tile";
import { formatDate, formatDateTime, formatMoney, humanize } from "@/lib/utilities/format";
import { cn } from "@/lib/utils";

const PROVIDER_LABEL = { google_ads: "Google Ads", meta_ads: "Meta Ads" } as const;
const METRICS = { spend: "Spend", clicks: "Clicks", conversions: "Conversions", impressions: "Impressions" } as const;
type MetricKey = keyof typeof METRICS;

export default async function ProjectAdsPage({ params, searchParams }: PageProps<"/projects/[projectId]/ads">) {
  const { projectId } = await params;
  const sp = await searchParams;
  const { can, session } = await getProjectContext(projectId);
  if (!can.viewAds) {
    return <EmptyState title="No advertising access">Ask an agency administrator to grant you ads access on this project.</EmptyState>;
  }
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const tz = session.organization.timezone;
  const { key, from, to } = resolvePeriod({ period: one(sp.period), from: one(sp.from), to: one(sp.to) }, tz);
  const metric: MetricKey = (one(sp.metric) ?? "spend") in METRICS ? (one(sp.metric) as MetricKey) ?? "spend" : "spend";
  const supabase = await createClient();

  const { data: mappings } = await supabase
    .from("project_ad_accounts")
    .select("id, ad_account:ad_accounts(id, provider, external_account_id, account_name, currency, account_status, last_synced_at)")
    .eq("project_id", projectId);
  const accounts = (mappings ?? []).filter((m) => m.ad_account);
  const accountIds = accounts.map((m) => m.ad_account!.id);

  const [{ data: metrics }, { data: daily }, { data: campaigns }, { data: available }] = await Promise.all([
    accountIds.length
      ? supabase.from("daily_ad_metrics")
          .select("ad_account_id, impressions, clicks, spend, conversions, conversion_value")
          .in("ad_account_id", accountIds).eq("entity_level", "account").gte("metric_date", from).lte("metric_date", to)
      : Promise.resolve({ data: [] }),
    accountIds.length ? supabase.rpc("report_ads_daily", { p_project_id: projectId, p_from: from, p_to: to }) : Promise.resolve({ data: [] }),
    accountIds.length ? supabase.rpc("report_ads_campaigns", { p_project_id: projectId, p_from: from, p_to: to }) : Promise.resolve({ data: [] }),
    can.grantAds
      ? supabase.from("ad_accounts").select("id, provider, account_name, external_account_id").order("account_name")
      : Promise.resolve({ data: [] }),
  ]);
  const unmapped = (available ?? []).filter((a) => !accountIds.includes(a.id));
  const currencies = new Set(accounts.map((m) => m.ad_account!.currency ?? session.organization.currency));
  const currency = currencies.size === 1 ? [...currencies][0] : null; // null = mixed, totals not comparable
  const totals = summarizeMetrics(metrics ?? []);
  const money = (n: number) => (currency ? formatMoney(n, currency) : n.toLocaleString(undefined, { maximumFractionDigits: 2 }));
  const accountById = new Map(accounts.map((m) => [m.ad_account!.id, m.ad_account!]));
  const basePath = `/projects/${projectId}/ads`;
  const exportQuery = new URLSearchParams({ project: projectId, period: "custom", from, to });

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PeriodPicker basePath={basePath} active={key} from={from} to={to} keep={{ metric: metric === "spend" ? undefined : metric }} />
        {can.exportAds && accounts.length > 0 && (
          <div className="flex gap-2">
            <a href={`/api/reports/ads-export?${exportQuery}`} className={buttonVariants({ size: "sm", variant: "outline" })}>Export daily CSV</a>
            <a href={`/api/reports/ads-export?${exportQuery}&view=campaigns`} className={buttonVariants({ size: "sm", variant: "outline" })}>Export campaigns CSV</a>
          </div>
        )}
      </div>
      <p className="-mt-3 text-xs text-muted-foreground">{formatDate(from)} – {formatDate(to)} · read-only data synced from the ad platforms.</p>

      {accounts.length === 0 ? (
        <EmptyState title="No ad accounts mapped to this project">
          {can.grantAds ? "Map an account below. Accounts are never shared with projects automatically." : "An agency administrator needs to map one."}
        </EmptyState>
      ) : (
        <>
          {!currency && (
            <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
              The mapped accounts use different currencies ({[...currencies].join(", ")}). Money totals add raw amounts; compare accounts individually below.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <StatTile label="Spend" value={money(totals.spend)} />
            <StatTile label="Impressions" value={totals.impressions.toLocaleString()} />
            <StatTile label="Clicks" value={totals.clicks.toLocaleString()} sub={totals.ctr == null ? undefined : `CTR ${(totals.ctr * 100).toFixed(2)}%`} />
            <StatTile label="Conversions" value={totals.conversions.toLocaleString(undefined, { maximumFractionDigits: 1 })} sub={totals.cpa == null ? undefined : `CPA ${money(totals.cpa)}`} />
            <StatTile label="Conversion value" value={money(totals.conversionValue)} />
            <StatTile label="ROAS" value={totals.roas == null ? "—" : `${totals.roas.toFixed(2)}×`} />
          </div>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>{METRICS[metric]} per day</CardTitle>
                <div className="flex rounded-md border p-0.5 text-xs">
                  {(Object.keys(METRICS) as MetricKey[]).map((m) => {
                    const q = new URLSearchParams({ period: key, ...(key === "custom" ? { from, to } : {}), metric: m });
                    return (
                      <Link key={m} href={`${basePath}?${q}`} className={cn("rounded px-2 py-1 text-muted-foreground hover:text-foreground", metric === m && "bg-accent font-medium text-foreground")}>
                        {METRICS[m]}
                      </Link>
                    );
                  })}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <DailyChart
                label={METRICS[metric]}
                data={(daily ?? []).map((d) => ({ date: d.metric_date, value: Number(d[metric]) }))}
                valueFormat={metric === "spend" && currency ? { currency } : { decimals: metric === "conversions" ? 1 : 0 }}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Campaigns</CardTitle></CardHeader>
            <CardContent>
              {(campaigns ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">No campaign activity in this period.</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Campaign</TableHead><TableHead>Status</TableHead>
                        <TableHead className="text-right">Spend</TableHead><TableHead className="text-right">Impr.</TableHead>
                        <TableHead className="text-right">Clicks</TableHead><TableHead className="text-right">CTR</TableHead>
                        <TableHead className="text-right">Conv.</TableHead><TableHead className="text-right">CPA</TableHead>
                        <TableHead className="text-right">ROAS</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {campaigns!.map((c) => {
                        const acct = accountById.get(c.ad_account_id);
                        const cur = acct?.currency ?? session.organization.currency;
                        const spend = Number(c.spend), conv = Number(c.conversions);
                        return (
                          <TableRow key={c.campaign_id}>
                            <TableCell>
                              <p className="font-medium">{c.campaign_name ?? "Unnamed campaign"}</p>
                              <p className="text-xs text-muted-foreground">{acct ? `${PROVIDER_LABEL[acct.provider]} · ${acct.account_name ?? acct.external_account_id}` : ""}</p>
                            </TableCell>
                            <TableCell>{c.campaign_status ? <Badge>{humanize(c.campaign_status.toLowerCase())}</Badge> : "—"}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatMoney(spend, cur)}</TableCell>
                            <TableCell className="text-right tabular-nums">{c.impressions.toLocaleString()}</TableCell>
                            <TableCell className="text-right tabular-nums">{c.clicks.toLocaleString()}</TableCell>
                            <TableCell className="text-right tabular-nums">{c.impressions ? `${((c.clicks / c.impressions) * 100).toFixed(2)}%` : "—"}</TableCell>
                            <TableCell className="text-right tabular-nums">{conv.toLocaleString(undefined, { maximumFractionDigits: 1 })}</TableCell>
                            <TableCell className="text-right tabular-nums">{conv ? formatMoney(spend / conv, cur) : "—"}</TableCell>
                            <TableCell className="text-right tabular-nums">{spend ? `${(Number(c.conversion_value) / spend).toFixed(2)}×` : "—"}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {accounts.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {accounts.map(({ id: mappingId, ad_account: a }) => {
            const t = summarizeMetrics((metrics ?? []).filter((m) => m.ad_account_id === a!.id));
            const cur = a!.currency ?? session.organization.currency;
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
                    <div className="flex flex-col items-end gap-1">
                      <Badge tone={a!.provider === "google_ads" ? "blue" : "violet"}>{PROVIDER_LABEL[a!.provider]}</Badge>
                      {a!.account_status && <StatusBadge value={a!.account_status.toLowerCase()} />}
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <dl className="grid grid-cols-3 gap-3 text-sm">
                    <Metric label="Spend" value={formatMoney(t.spend, cur)} />
                    <Metric label="Clicks" value={t.clicks.toLocaleString()} />
                    <Metric label="Conversions" value={t.conversions.toLocaleString(undefined, { maximumFractionDigits: 1 })} />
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
      )}

      {can.grantAds && (
        <Card className="max-w-xl">
          <CardHeader><CardTitle>Map an ad account</CardTitle></CardHeader>
          <CardContent>
            {unmapped.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No other ad accounts are available. <Link href="/settings/integrations" className="text-primary hover:underline">Connect Google Ads or Meta</Link>.
              </p>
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
