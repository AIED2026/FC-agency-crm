import Link from "next/link";
import { getProjectContext } from "@/modules/projects/queries";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { ActivityFeed, ACTIVITY_SELECT } from "@/components/activity/activity-feed";
import { Constants } from "@/lib/validation/constants";
import { formatDate, formatMinutes, humanize, todayIn } from "@/lib/utilities/format";

export default async function ProjectOverviewPage({ params }: PageProps<"/projects/[projectId]">) {
  const { projectId } = await params;
  const { project, session } = await getProjectContext(projectId);
  const supabase = await createClient();
  const today = todayIn(session.organization.timezone);

  const [{ data: tasks }, { data: milestones }, { data: activity }, { data: logs }] = await Promise.all([
    supabase.from("tasks").select("status, due_date").eq("project_id", projectId),
    supabase.from("project_milestones").select("id, title, due_date, status").eq("project_id", projectId)
      .not("status", "in", "(completed,cancelled)").order("due_date", { nullsFirst: false }).limit(5),
    supabase.from("activity_events").select(ACTIVITY_SELECT).eq("project_id", projectId)
      .order("created_at", { ascending: false }).limit(10),
    supabase.from("work_logs").select("time_spent_minutes").eq("project_id", projectId),
  ]);

  const counts = Object.fromEntries(Constants.task_status.map((s) => [s, 0])) as Record<string, number>;
  for (const t of tasks ?? []) counts[t.status]++;
  const total = tasks?.length ?? 0;
  const done = counts.completed;
  const overdue = (tasks ?? []).filter((t) => t.due_date && t.due_date < today && !["completed", "cancelled"].includes(t.status)).length;
  const progress = total - counts.cancelled > 0 ? Math.round((done / (total - counts.cancelled)) * 100) : 0;
  const minutes = (logs ?? []).reduce((sum, l) => sum + l.time_spent_minutes, 0);

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Progress</CardTitle></CardHeader>
        <CardContent>
          <div className="mb-2 flex items-baseline justify-between text-sm">
            <span><span className="text-2xl font-semibold tabular-nums">{progress}%</span> complete</span>
            <span className="text-muted-foreground">{done} of {total - counts.cancelled} tasks</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary" style={{ width: `${progress}%` }} />
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            {(["todo", "in_progress", "blocked", "internal_review", "awaiting_approval"] as const).map((s) => (
              <div key={s}>
                <dt className="text-muted-foreground">{humanize(s)}</dt>
                <dd className={`font-semibold tabular-nums ${s === "blocked" && counts[s] ? "text-red-600" : ""}`}>{counts[s]}</dd>
              </div>
            ))}
            <div>
              <dt className="text-muted-foreground">Overdue</dt>
              <dd className={`font-semibold tabular-nums ${overdue ? "text-red-600" : ""}`}>{overdue}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Time logged</dt>
              <dd className="font-semibold tabular-nums">{formatMinutes(minutes)}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Details</CardTitle></CardHeader>
        <CardContent>
          <dl className="grid gap-2 text-sm">
            <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Manager</dt><dd>{project.manager?.full_name || project.manager?.email || "—"}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Start</dt><dd>{formatDate(project.start_date)}</dd></div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Deadline</dt>
              <dd className={project.deadline && project.deadline < today && !["completed", "cancelled"].includes(project.status) ? "font-medium text-red-600" : ""}>
                {formatDate(project.deadline)}
              </dd>
            </div>
            {project.project_code && <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Code</dt><dd>{project.project_code}</dd></div>}
          </dl>
          {project.description && <p className="mt-4 whitespace-pre-wrap text-sm text-muted-foreground">{project.description}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Upcoming milestones</CardTitle></CardHeader>
        <CardContent>
          {(milestones ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No open milestones.</p>
          ) : (
            <ul className="grid gap-2.5">
              {milestones!.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 text-sm">
                  <span>
                    {m.title}
                    <span className={`block text-xs ${m.due_date && m.due_date < today ? "text-red-600" : "text-muted-foreground"}`}>{formatDate(m.due_date)}</span>
                  </span>
                  <StatusBadge value={m.status} />
                </li>
              ))}
            </ul>
          )}
          <Link href={`/projects/${projectId}/milestones`} className="mt-3 inline-block text-sm text-primary hover:underline">All milestones</Link>
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Recent activity</CardTitle></CardHeader>
        <CardContent><ActivityFeed items={activity ?? []} timeZone={session.organization.timezone} /></CardContent>
      </Card>
    </div>
  );
}
