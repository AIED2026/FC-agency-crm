import Link from "next/link";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/dashboard/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { TaskStatusForm } from "@/components/tasks/task-status-form";
import { WorkLogForm } from "@/components/tasks/work-log-form";
import { addDays, formatDate, formatMinutes, humanize, todayIn } from "@/lib/utilities/format";
import { listLoggableProjects } from "@/modules/projects/queries";

export const metadata = { title: "My work" };

type TaskRow = { id: string; title: string; status: string; priority: string; due_date: string | null; project_id: string; project: { project_name: string } | null };

export default async function MyWorkPage() {
  const session = await getSession();
  const supabase = await createClient();
  const tz = session.organization.timezone;
  const today = todayIn(tz);
  const weekAgo = addDays(today, -6);
  const nextWeek = addDays(today, 7);

  const [{ data: tasks }, { data: reviews }, { data: logs }, projects] = await Promise.all([
    supabase.from("tasks")
      .select("id, title, status, priority, due_date, project_id, project:projects(project_name)")
      .eq("assigned_to", session.userId).not("status", "in", "(completed,cancelled)")
      .order("due_date", { ascending: true, nullsFirst: false }),
    supabase.from("tasks")
      .select("id, title, status, priority, due_date, project_id, project:projects(project_name)")
      .eq("reviewer_id", session.userId).in("status", ["internal_review", "awaiting_approval"]),
    supabase.from("work_logs")
      .select("id, description, time_spent_minutes, work_date, work_type, project:projects(project_name)")
      .eq("user_id", session.userId).gte("work_date", weekAgo).order("work_date", { ascending: false }).order("created_at", { ascending: false }),
    listLoggableProjects(),
  ]);

  const groups: [string, TaskRow[]][] = [
    ["Overdue", []], ["Due today", []], ["This week", []], ["Later", []], ["No due date", []],
  ];
  for (const t of (tasks ?? []) as TaskRow[]) {
    const i = !t.due_date ? 4 : t.due_date < today ? 0 : t.due_date === today ? 1 : t.due_date <= nextWeek ? 2 : 3;
    groups[i][1].push(t);
  }
  const weekMinutes = (logs ?? []).reduce((s, l) => s + l.time_spent_minutes, 0);
  const todayMinutes = (logs ?? []).filter((l) => l.work_date === today).reduce((s, l) => s + l.time_spent_minutes, 0);

  return (
    <>
      <PageHeader title="My work" description={`${tasks?.length ?? 0} open tasks assigned to you`} />
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="grid h-fit gap-6">
          {(reviews ?? []).length > 0 && (
            <Card>
              <CardHeader><CardTitle>Waiting for your review</CardTitle></CardHeader>
              <CardContent><TaskList tasks={reviews as TaskRow[]} today={today} /></CardContent>
            </Card>
          )}
          {groups.filter(([, list]) => list.length > 0).map(([label, list]) => (
            <Card key={label}>
              <CardHeader>
                <CardTitle className={label === "Overdue" ? "text-red-600" : undefined}>{label} <span className="font-normal text-muted-foreground">({list.length})</span></CardTitle>
              </CardHeader>
              <CardContent><TaskList tasks={list} today={today} editable /></CardContent>
            </Card>
          ))}
          {(tasks ?? []).length === 0 && (reviews ?? []).length === 0 && (
            <Card><CardContent className="p-6 text-sm text-muted-foreground">You have no open tasks. Log any other work you did today using the daily update form.</CardContent></Card>
          )}
        </div>
        <div className="grid h-fit gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Daily update</CardTitle>
              <p className="text-sm text-muted-foreground">Log work even when it isn&apos;t tied to a task.</p>
            </CardHeader>
            <CardContent>
              {projects.length === 0 ? (
                <p className="text-sm text-muted-foreground">You aren&apos;t a contributor on any active project yet.</p>
              ) : (
                <WorkLogForm today={today} projects={projects} />
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Last 7 days</CardTitle>
              <p className="text-sm text-muted-foreground">Today {formatMinutes(todayMinutes)} · week {formatMinutes(weekMinutes)}</p>
            </CardHeader>
            <CardContent>
              {(logs ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing logged yet.</p>
              ) : (
                <ul className="grid gap-3 text-sm">
                  {logs!.map((l) => (
                    <li key={l.id}>
                      <p className="font-medium">{l.project?.project_name} <span className="font-normal text-muted-foreground">· {formatMinutes(l.time_spent_minutes)} · {humanize(l.work_type)}</span></p>
                      <p className="text-muted-foreground">{l.description}</p>
                      <p className="text-xs text-muted-foreground">{formatDate(l.work_date)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

function TaskList({ tasks, today, editable }: { tasks: TaskRow[]; today: string; editable?: boolean }) {
  return (
    <ul className="divide-y">
      {tasks.map((t) => (
        <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
          <div className="min-w-0">
            <Link href={`/projects/${t.project_id}/tasks/${t.id}`} className="block truncate text-sm font-medium hover:underline">{t.title}</Link>
            <p className="text-xs text-muted-foreground">
              {t.project?.project_name} · <span className={t.due_date && t.due_date < today ? "text-red-600" : ""}>{formatDate(t.due_date)}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge value={t.priority} />
            {editable ? <TaskStatusForm taskId={t.id} status={t.status} /> : <StatusBadge value={t.status} />}
          </div>
        </li>
      ))}
    </ul>
  );
}
