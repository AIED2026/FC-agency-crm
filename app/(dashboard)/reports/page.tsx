import Link from "next/link";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { hasAgencyAccess, ORG_ROLE_LABELS } from "@/lib/permissions";
import { resolvePeriod } from "@/modules/reports/period";
import { PageHeader, EmptyState } from "@/components/dashboard/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PeriodPicker } from "@/components/reports/period-picker";
import { StatTile } from "@/components/reports/stat-tile";
import { formatDate, formatMinutes, formatMoney } from "@/lib/utilities/format";

export const metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const session = await getSession();
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const { key, from, to } = resolvePeriod({ period: one(sp.period), from: one(sp.from), to: one(sp.to) }, session.organization.timezone);
  const agency = hasAgencyAccess(session.role);
  const supabase = await createClient();

  const [{ data: projects }, { data: team }] = await Promise.all([
    supabase.rpc("report_project_summary", { p_from: from, p_to: to }),
    agency
      ? supabase.rpc("report_team_summary", { p_organization_id: session.organization.id, p_from: from, p_to: to })
      : Promise.resolve({ data: null }),
  ]);
  const rows = projects ?? [];
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0);
  const adsRows = rows.filter((r) => r.ads_visible);
  const currency = session.organization.currency;
  const exportQuery = new URLSearchParams({ period: "custom", from, to });

  return (
    <>
      <PageHeader
        title="Reports"
        description={`${formatDate(from)} – ${formatDate(to)}${agency ? " · all projects" : " · projects you belong to"}`}
        actions={<a href={`/api/reports/projects-export?${exportQuery}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Export CSV</a>}
      />
      <div className="mb-6"><PeriodPicker basePath="/reports" active={key} from={from} to={to} /></div>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Active projects" value={rows.filter((r) => r.status === "active").length.toLocaleString()} sub={`${rows.length} open in total`} />
        <StatTile label="Tasks completed" value={sum((r) => r.tasks_completed_in_period).toLocaleString()} sub="in period" />
        <StatTile label="Open tasks" value={sum((r) => r.tasks_open).toLocaleString()} />
        <StatTile label="Overdue tasks" value={sum((r) => r.tasks_overdue).toLocaleString()} sub={`${sum((r) => r.tasks_blocked)} blocked`} />
        <StatTile label="Time logged" value={formatMinutes(sum((r) => r.minutes_logged_in_period))} sub="in period" />
        <StatTile
          label="Ad spend"
          value={adsRows.length ? formatMoney(adsRows.reduce((s, r) => s + Number(r.ad_spend), 0), currency) : "—"}
          sub={adsRows.length ? `${adsRows.length} project${adsRows.length === 1 ? "" : "s"} with ads access` : "No ads access"}
        />
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Projects</CardTitle>
          <p className="text-xs text-muted-foreground">
            Ad figures are summed in each account&apos;s own currency and shown only where you have ads access. For mixed-currency projects, use the project&apos;s Advertising tab.
          </p>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <EmptyState title="No projects to report on" />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Project</TableHead><TableHead>Status</TableHead><TableHead>Deadline</TableHead>
                    <TableHead className="text-right">Open</TableHead><TableHead className="text-right">Overdue</TableHead>
                    <TableHead className="text-right">Done</TableHead><TableHead className="text-right">Logged</TableHead>
                    <TableHead className="text-right">Spend</TableHead><TableHead className="text-right">Conv.</TableHead>
                    <TableHead className="text-right">ROAS</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => {
                    const spend = Number(r.ad_spend);
                    return (
                      <TableRow key={r.project_id}>
                        <TableCell>
                          <Link href={`/projects/${r.project_id}`} className="font-medium hover:underline">{r.project_name}</Link>
                          <p className="text-xs text-muted-foreground">{r.client_name}{r.manager_name ? ` · ${r.manager_name}` : ""}</p>
                        </TableCell>
                        <TableCell><StatusBadge value={r.status} /></TableCell>
                        <TableCell className="whitespace-nowrap">{formatDate(r.deadline)}</TableCell>
                        <TableCell className="text-right tabular-nums">{r.tasks_open}</TableCell>
                        <TableCell className={`text-right tabular-nums ${r.tasks_overdue ? "font-medium text-red-600" : ""}`}>{r.tasks_overdue}</TableCell>
                        <TableCell className="text-right tabular-nums">{r.tasks_completed_in_period}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatMinutes(r.minutes_logged_in_period)}</TableCell>
                        <TableCell className="text-right tabular-nums">{r.ads_visible ? formatMoney(spend, currency) : "—"}</TableCell>
                        <TableCell className="text-right tabular-nums">{r.ads_visible ? Number(r.ad_conversions).toLocaleString(undefined, { maximumFractionDigits: 1 }) : "—"}</TableCell>
                        <TableCell className="text-right tabular-nums">{r.ads_visible && spend ? `${(Number(r.ad_conversion_value) / spend).toFixed(2)}×` : "—"}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {team && (
        <Card>
          <CardHeader>
            <CardTitle>Team workload</CardTitle>
            <p className="text-xs text-muted-foreground">Visible to owners, admins and operations managers.</p>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Person</TableHead><TableHead>Role</TableHead>
                    <TableHead className="text-right">Projects</TableHead><TableHead className="text-right">Open tasks</TableHead>
                    <TableHead className="text-right">Overdue</TableHead><TableHead className="text-right">Completed</TableHead>
                    <TableHead className="text-right">Logged</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {team.map((m) => (
                    <TableRow key={m.user_id}>
                      <TableCell>
                        <p className="font-medium">{m.full_name}</p>
                        {m.job_title && <p className="text-xs text-muted-foreground">{m.job_title}</p>}
                      </TableCell>
                      <TableCell>{ORG_ROLE_LABELS[m.role]}</TableCell>
                      <TableCell className="text-right tabular-nums">{m.projects}</TableCell>
                      <TableCell className="text-right tabular-nums">{m.tasks_open}</TableCell>
                      <TableCell className={`text-right tabular-nums ${m.tasks_overdue ? "font-medium text-red-600" : ""}`}>{m.tasks_overdue}</TableCell>
                      <TableCell className="text-right tabular-nums">{m.tasks_completed_in_period}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMinutes(m.minutes_logged_in_period)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}
