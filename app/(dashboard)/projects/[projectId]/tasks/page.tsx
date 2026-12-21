import Link from "next/link";
import { getProjectContext, listProjectAssignees } from "@/modules/projects/queries";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { EmptyState } from "@/components/dashboard/page-header";
import { TaskForm } from "@/components/tasks/task-form";
import { TaskStatusForm } from "@/components/tasks/task-status-form";
import { formatDate, isOverdue, todayIn } from "@/lib/utilities/format";
import { Constants } from "@/lib/validation/constants";

export default async function ProjectTasksPage({ params, searchParams }: PageProps<"/projects/[projectId]/tasks">) {
  const { projectId } = await params;
  const { show } = await searchParams;
  const { can, session } = await getProjectContext(projectId);
  const supabase = await createClient();
  const today = todayIn(session.organization.timezone);
  const showClosed = show === "all";

  let query = supabase
    .from("tasks")
    .select("id, title, status, priority, due_date, parent_task_id, assignee:profiles!tasks_assigned_to_fkey(full_name, email), task_checklist_items(is_completed), task_comments(count)")
    .eq("project_id", projectId)
    .order("position")
    .order("created_at");
  if (!showClosed) query = query.not("status", "in", "(completed,cancelled)");

  const [{ data: tasks }, assignees] = await Promise.all([query, can.contribute ? listProjectAssignees(projectId) : []]);
  const order = new Map(Constants.task_status.map((s, i) => [s, i]));
  const sorted = [...(tasks ?? [])].sort((a, b) => order.get(a.status)! - order.get(b.status)!);

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
      <div>
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm text-muted-foreground">{sorted.length} {showClosed ? "tasks" : "open tasks"}</p>
          <Link href={showClosed ? `/projects/${projectId}/tasks` : `/projects/${projectId}/tasks?show=all`} className="text-sm text-primary hover:underline">
            {showClosed ? "Hide completed" : "Show completed & cancelled"}
          </Link>
        </div>
        {sorted.length === 0 ? (
          <EmptyState title="No tasks here">{can.contribute ? "Add the first task using the form." : undefined}</EmptyState>
        ) : (
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Task</TableHead>
                  <TableHead>Assignee</TableHead>
                  <TableHead>Due</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.map((t) => {
                  const items = t.task_checklist_items ?? [];
                  const doneItems = items.filter((i) => i.is_completed).length;
                  return (
                    <TableRow key={t.id}>
                      <TableCell className="max-w-80">
                        <Link href={`/projects/${projectId}/tasks/${t.id}`} className="font-medium hover:underline">
                          {t.parent_task_id && <span className="text-muted-foreground">↳ </span>}{t.title}
                        </Link>
                        <div className="text-xs text-muted-foreground">
                          {items.length > 0 && `☑ ${doneItems}/${items.length}`}
                          {items.length > 0 && (t.task_comments?.[0]?.count ?? 0) > 0 && " · "}
                          {(t.task_comments?.[0]?.count ?? 0) > 0 && `💬 ${t.task_comments![0].count}`}
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{t.assignee?.full_name || t.assignee?.email || "—"}</TableCell>
                      <TableCell className={isOverdue(t.due_date, t.status, today) ? "font-medium text-red-600" : "text-muted-foreground"}>
                        {formatDate(t.due_date)}
                      </TableCell>
                      <TableCell><StatusBadge value={t.priority} /></TableCell>
                      <TableCell>
                        {can.contribute ? <TaskStatusForm taskId={t.id} status={t.status} /> : <StatusBadge value={t.status} />}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        )}
      </div>
      {can.contribute && (
        <Card className="h-fit">
          <CardHeader><CardTitle>New task</CardTitle></CardHeader>
          <CardContent><TaskForm projectId={projectId} assignees={assignees} /></CardContent>
        </Card>
      )}
    </div>
  );
}
