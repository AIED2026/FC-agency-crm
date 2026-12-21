import Link from "next/link";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { summarizeMetrics } from "@/modules/analytics/ad-metrics";
import { PageHeader, EmptyState } from "@/components/dashboard/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { addDays, formatDateTime, formatMoney, todayIn } from "@/lib/utilities/format";

export const metadata = { title: "Ads manager" };

const PROVIDER_LABEL = { google_ads: "Google Ads", meta_ads: "Meta Ads" } as const;

export default async function AdsManagerPage() {
  const session = await getSession();
  const supabase = await createClient();
  const tz = session.organization.timezone;
  const since = addDays(todayIn(tz), -29);

  // RLS: agency staff see every account; others only accounts mapped to projects where they have ads access.
  const [{ data: accounts }, { data: metrics }] = await Promise.all([
    supabase.from("ad_accounts")
      .select("id, provider, external_account_id, account_name, currency, account_status, last_synced_at, project_ad_accounts(project:projects(id, project_name))")
      .order("account_name"),
    supabase.from("daily_ad_metrics")
      .select("ad_account_id, impressions, clicks, spend, conversions, conversion_value")
      .eq("entity_level", "account").gte("metric_date", since),
  ]);

  return (
    <>
      <PageHeader title="Ads manager" description="Read-only Google Ads and Meta performance for the last 30 days." />
      {(accounts ?? []).length === 0 ? (
        <EmptyState title="No ad accounts available">
          Accounts appear here once Google Ads or Meta is connected and the account is mapped to a project you have ads access on.
        </EmptyState>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Account</TableHead>
                <TableHead>Projects</TableHead>
                <TableHead className="text-right">Spend</TableHead>
                <TableHead className="text-right">Clicks</TableHead>
                <TableHead className="text-right">CTR</TableHead>
                <TableHead className="text-right">Conv.</TableHead>
                <TableHead className="text-right">ROAS</TableHead>
                <TableHead>Synced</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {accounts!.map((a) => {
                const t = summarizeMetrics((metrics ?? []).filter((m) => m.ad_account_id === a.id));
                const projects = a.project_ad_accounts.map((p) => p.project).filter((p) => !!p);
                return (
                  <TableRow key={a.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Badge tone={a.provider === "google_ads" ? "blue" : "violet"}>{PROVIDER_LABEL[a.provider]}</Badge>
                        <span className="font-medium">{a.account_name ?? a.external_account_id}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">{a.external_account_id}{a.account_status ? ` · ${a.account_status}` : ""}</p>
                    </TableCell>
                    <TableCell className="text-sm">
                      {projects.length === 0 ? (
                        <span className="text-amber-600">Not mapped</span>
                      ) : (
                        projects.map((p, i) => (
                          <span key={p.id}>{i > 0 && ", "}<Link href={`/projects/${p.id}/ads`} className="hover:underline">{p.project_name}</Link></span>
                        ))
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(t.spend, a.currency ?? session.organization.currency)}</TableCell>
                    <TableCell className="text-right tabular-nums">{t.clicks.toLocaleString()}</TableCell>
                    <TableCell className="text-right tabular-nums">{t.ctr == null ? "—" : `${(t.ctr * 100).toFixed(2)}%`}</TableCell>
                    <TableCell className="text-right tabular-nums">{t.conversions.toLocaleString(undefined, { maximumFractionDigits: 1 })}</TableCell>
                    <TableCell className="text-right tabular-nums">{t.roas == null ? "—" : `${t.roas.toFixed(2)}×`}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{formatDateTime(a.last_synced_at, tz)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </>
  );
}
