import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock, FolderKanban, OctagonX } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/dashboard/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { ActivityFeed, ACTIVITY_SELECT } from "@/components/activity/activity-feed";
import { formatDate, todayIn } from "@/lib/utilities/format";
import { hasAgencyAccess } from "@/lib/permissions";

export const metadata = { title: "Overview" };

const OPEN = "(completed,cancelled)";

export default async function OverviewPage() {
  const session = await getSession();
  const supabase = await createClient();
  const today = todayIn(session.organization.timezone);

  // Every query is RLS-scoped: agency staff see the whole agency, others their projects.
  const [activeProjects, openTasks, overdueTasks, blockedTasks, delayedProjects, myDue, activity] = await Promise.all([
    supabase.from("projects").select("id", { count: "exact", head: true }).eq("status", "active").is("archived_at", null),
    supabase.from("tasks").select("id", { count: "exact", head: true }).not("status", "in", OPEN),
    supabase.from("tasks").select("id", { count: "exact", head: true }).not("status", "in", OPEN).lt("due_date", today),
    supabase.from("tasks").select("id", { count: "exact", head: true }).eq("status", "blocked"),
    supabase
      .from("projects")
      .select("id, project_name, deadline, status, client:clients(client_name)")
      .in("status", ["planning", "active", "on_hold"])
      .is("archived_at", null)
      .lt("deadline", today)
      .order("deadline")
      .limit(8),
    supabase
      .from("tasks")
      .select("id, title, due_date, status, priority, project_id, project:projects(project_name)")
      .eq("assigned_to", session.userId)
      .not("status", "in", OPEN)
      .order("due_date", { ascending: true, nullsFirst: false })
      .limit(8),
    supabase.from("activity_events").select(ACTIVITY_SELECT).order("created_at", { ascending: false }).limit(12),
  ]);

  const stats = [
    { label: "Active projects", value: activeProjects.count ?? 0, icon: FolderKanban, href: "/projects?status=active" },
    { label: "Open tasks", value: openTasks.count ?? 0, icon: CheckCircle2, href: "/my-work" },
    { label: "Overdue tasks", value: overdueTasks.count ?? 0, icon: Clock, tone: "text-amber-600" },
    { label: "Blocked tasks", value: blockedTasks.count ?? 0, icon: OctagonX, tone: "text-red-600" },
  ];

  return (
    <>
      <PageHeader
        title={`Hello, ${session.fullName.split(" ")[0] || "there"}`}
        description={hasAgencyAccess(session.role) ? "Agency-wide view" : "Across the projects you're assigned to"}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, tone, href }) => {
          const body = (
            <Card className="h-full">
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-sm text-muted-foreground">{label}</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
                </div>
                <Icon className={`size-5 ${tone ?? "text-muted-foreground"}`} />
              </CardContent>
            </Card>
          );
          return href ? <Link key={label} href={href}>{body}</Link> : <div key={label}>{body}</div>;
        })}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>My open tasks</CardTitle></CardHeader>
          <CardContent>
            {(myDue.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing assigned to you. 🎉</p>
            ) : (
              <ul className="divide-y">
                {myDue.data!.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <Link href={`/projects/${t.project_id}/tasks/${t.id}`} className="block truncate text-sm font-medium hover:underline">
                        {t.title}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">{t.project?.project_name}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className={`text-xs ${t.due_date && t.due_date < today ? "font-medium text-red-600" : "text-muted-foreground"}`}>
                        {formatDate(t.due_date)}
                      </span>
                      <StatusBadge value={t.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-600" /> Past deadline
            </CardTitle>
          </CardHeader>
          <CardContent>
            {(delayedProjects.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No projects are past their deadline.</p>
            ) : (
              <ul className="grid gap-2.5">
                {delayedProjects.data!.map((p) => (
                  <li key={p.id} className="text-sm">
                    <Link href={`/projects/${p.id}`} className="font-medium hover:underline">{p.project_name}</Link>
                    <p className="text-xs text-muted-foreground">
                      {p.client?.client_name} · due {formatDate(p.deadline)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader><CardTitle>Recent activity</CardTitle></CardHeader>
          <CardContent>
            <ActivityFeed items={activity.data ?? []} timeZone={session.organization.timezone} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
