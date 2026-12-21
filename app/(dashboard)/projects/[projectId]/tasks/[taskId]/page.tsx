import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check } from "lucide-react";
import { getProjectContext, listProjectAssignees } from "@/modules/projects/queries";
import { createClient } from "@/lib/supabase/server";
import { addChecklistItem, deleteComment, deleteTask, deleteWorkLog, toggleChecklistItem } from "@/modules/tasks/actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { TaskStatusForm } from "@/components/tasks/task-status-form";
import { CommentForm } from "@/components/tasks/comment-form";
import { WorkLogForm } from "@/components/tasks/work-log-form";
import { TaskEditForm } from "@/components/tasks/task-edit-form";
import { TaskForm } from "@/components/tasks/task-form";
import { ReviewForm } from "@/components/tasks/review-form";
import { FileUpload } from "@/components/files/file-upload";
import { ATTACHMENT_SELECT, AttachmentList } from "@/components/files/attachment-list";
import { formatDate, formatDateTime, formatMinutes, isOverdue, todayIn } from "@/lib/utilities/format";
import { cn } from "@/lib/utils";

export default async function TaskPage({ params }: PageProps<"/projects/[projectId]/tasks/[taskId]">) {
  const { projectId, taskId } = await params;
  const { can, session } = await getProjectContext(projectId);
  const supabase = await createClient();
  const tz = session.organization.timezone;
  const today = todayIn(tz);

  const { data: task } = await supabase
    .from("tasks")
    .select(`*,
      assignee:profiles!tasks_assigned_to_fkey(full_name, email),
      reviewer:profiles!tasks_reviewer_id_fkey(full_name, email),
      creator:profiles!tasks_created_by_fkey(full_name, email)`)
    .eq("id", taskId)
    .eq("project_id", projectId)
    .maybeSingle();
  if (!task) notFound();

  const [{ data: parent }, { data: checklist }, { data: comments }, { data: subtasks }, { data: logs }, { data: reviews }, { data: files }, assignees] = await Promise.all([
    task.parent_task_id
      ? supabase.from("tasks").select("id, title").eq("id", task.parent_task_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("task_checklist_items").select("id, title, is_completed").eq("task_id", taskId).order("position"),
    supabase.from("task_comments").select("id, comment, created_at, deleted_at, user_id, author:profiles!task_comments_user_id_fkey(full_name, email)")
      .eq("task_id", taskId).order("created_at"),
    supabase.from("tasks").select("id, title, status").eq("parent_task_id", taskId).order("position"),
    supabase.from("work_logs").select("id, user_id, description, time_spent_minutes, work_date, user:profiles!work_logs_user_id_fkey(full_name)")
      .eq("task_id", taskId).order("work_date", { ascending: false }),
    supabase.from("task_reviews").select("id, status, feedback, reviewed_at, created_at, reviewer:profiles!task_reviews_reviewer_id_fkey(full_name, email)")
      .eq("task_id", taskId).order("created_at", { ascending: false }),
    supabase.from("attachments").select(ATTACHMENT_SELECT).eq("entity_type", "task").eq("entity_id", taskId).order("created_at", { ascending: false }),
    can.contribute ? listProjectAssignees(projectId) : Promise.resolve([]),
  ]);
  const canReview = task.status === "internal_review" && (task.reviewer_id === session.userId || can.manage);

  const loggedMinutes = (logs ?? []).reduce((s, l) => s + l.time_spent_minutes, 0);
  const person = (p: { full_name: string; email: string } | null) => p?.full_name || p?.email || "—";

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="grid gap-6">
        <div>
          <Link href={`/projects/${projectId}/tasks`} className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" /> Tasks
          </Link>
          {parent && (
            <p className="text-sm text-muted-foreground">
              Subtask of <Link href={`/projects/${projectId}/tasks/${parent.id}`} className="hover:underline">{parent.title}</Link>
            </p>
          )}
          <h2 className="text-xl font-semibold">{task.title}</h2>
          {task.description && <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{task.description}</p>}
          {can.contribute && (
            <details className="group mt-3 rounded-lg border">
              <summary className="cursor-pointer list-none px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground">
                Edit task
              </summary>
              <div className="border-t p-4">
                <TaskEditForm projectId={projectId} task={task} assignees={assignees} />
                {can.manage && (
                  <form action={deleteTask.bind(null, task.id, projectId)} className="mt-4 border-t pt-4">
                    <Button size="sm" variant="ghost" className="px-0 text-muted-foreground hover:text-destructive">
                      Delete this task{(subtasks ?? []).length > 0 ? " and its subtasks" : ""}
                    </Button>
                  </form>
                )}
              </div>
            </details>
          )}
        </div>

        {(canReview || (reviews ?? []).length > 0) && (
          <Card>
            <CardHeader><CardTitle>Review</CardTitle></CardHeader>
            <CardContent className="grid gap-4">
              {canReview && <ReviewForm projectId={projectId} taskId={task.id} />}
              {(reviews ?? []).map((r) => (
                <div key={r.id} className="text-sm">
                  <div className="flex items-center gap-2">
                    <StatusBadge value={r.status} />
                    <span className="font-medium">{person(r.reviewer)}</span>
                    <span className="text-xs text-muted-foreground">{formatDateTime(r.reviewed_at ?? r.created_at, tz)}</span>
                  </div>
                  {r.feedback && <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{r.feedback}</p>}
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader><CardTitle>Checklist</CardTitle></CardHeader>
          <CardContent className="grid gap-2">
            {(checklist ?? []).map((item) => (
              <form key={item.id} action={toggleChecklistItem.bind(null, item.id, !item.is_completed, projectId, taskId)}>
                <button
                  disabled={!can.contribute}
                  className="flex w-full items-center gap-2.5 rounded-md px-1 py-1 text-left text-sm hover:bg-accent disabled:hover:bg-transparent"
                >
                  <span className={cn("flex size-4 items-center justify-center rounded border", item.is_completed && "border-primary bg-primary text-primary-foreground")}>
                    {item.is_completed && <Check className="size-3" />}
                  </span>
                  <span className={cn(item.is_completed && "text-muted-foreground line-through")}>{item.title}</span>
                </button>
              </form>
            ))}
            {(checklist ?? []).length === 0 && <p className="text-sm text-muted-foreground">No checklist items.</p>}
            {can.contribute && (
              <form action={addChecklistItem.bind(null, projectId)} className="mt-1 flex gap-2">
                <input type="hidden" name="task_id" value={taskId} />
                <Input name="title" placeholder="Add an item" required aria-label="New checklist item" className="h-8" />
                <Button size="sm" variant="outline">Add</Button>
              </form>
            )}
          </CardContent>
        </Card>

        {((subtasks ?? []).length > 0 || (can.contribute && !task.parent_task_id)) && (
          <Card>
            <CardHeader><CardTitle>Subtasks</CardTitle></CardHeader>
            <CardContent className="grid gap-4">
              <ul className="grid gap-2">
                {subtasks!.map((s) => (
                  <li key={s.id} className="flex items-center justify-between text-sm">
                    <Link href={`/projects/${projectId}/tasks/${s.id}`} className="hover:underline">{s.title}</Link>
                    <StatusBadge value={s.status} />
                  </li>
                ))}
              </ul>
              {can.contribute && !task.parent_task_id && (
                <details>
                  <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">Add a subtask</summary>
                  <div className="mt-3"><TaskForm projectId={projectId} assignees={assignees} parentTaskId={task.id} submitLabel="Add subtask" /></div>
                </details>
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader><CardTitle>Files</CardTitle></CardHeader>
          <CardContent className="grid gap-3">
            <AttachmentList files={files ?? []} projectId={projectId} userId={session.userId} canManage={can.manage} timeZone={tz} />
            {can.contribute && (
              <FileUpload organizationId={session.organization.id} projectId={projectId} entityType="task" entityId={task.id} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Comments</CardTitle></CardHeader>
          <CardContent className="grid gap-4">
            {(comments ?? []).map((c) => (
              <div key={c.id} className="text-sm">
                <div className="flex items-center justify-between gap-2">
                  <p>
                    <span className="font-medium">{person(c.author)}</span>{" "}
                    <span className="text-xs text-muted-foreground">{formatDateTime(c.created_at, tz)}</span>
                  </p>
                  {!c.deleted_at && c.user_id === session.userId && (
                    <form action={deleteComment.bind(null, c.id, projectId, taskId)}>
                      <button className="text-xs text-muted-foreground hover:text-destructive">Delete</button>
                    </form>
                  )}
                </div>
                {c.deleted_at ? (
                  <p className="italic text-muted-foreground">Comment deleted</p>
                ) : (
                  <p className="mt-0.5 whitespace-pre-wrap">{c.comment}</p>
                )}
              </div>
            ))}
            {(comments ?? []).length === 0 && <p className="text-sm text-muted-foreground">No comments yet.</p>}
            {can.contribute && <CommentForm projectId={projectId} taskId={taskId} />}
          </CardContent>
        </Card>
      </div>

      <div className="grid h-fit gap-6">
        <Card>
          <CardContent className="grid gap-3 p-5 text-sm">
            <div>
              <p className="mb-1 text-muted-foreground">Status</p>
              {can.contribute ? <TaskStatusForm taskId={task.id} status={task.status} className="h-9 w-full" /> : <StatusBadge value={task.status} />}
            </div>
            <Row label="Priority"><StatusBadge value={task.priority} /></Row>
            <Row label="Assignee">{person(task.assignee)}</Row>
            <Row label="Reviewer">{person(task.reviewer)}</Row>
            <Row label="Due">
              <span className={isOverdue(task.due_date, task.status, today) ? "font-medium text-red-600" : ""}>{formatDate(task.due_date)}</span>
            </Row>
            <Row label="Estimate">{task.estimated_hours != null ? `${task.estimated_hours}h` : "—"}</Row>
            <Row label="Logged">{formatMinutes(loggedMinutes)}</Row>
            <Row label="Created by">{person(task.creator)}</Row>
            {task.completed_at && <Row label="Completed">{formatDateTime(task.completed_at, tz)}</Row>}
          </CardContent>
        </Card>
        {can.contribute && (
          <Card>
            <CardHeader><CardTitle>Log work</CardTitle></CardHeader>
            <CardContent><WorkLogForm today={today} projectId={projectId} taskId={taskId} /></CardContent>
          </Card>
        )}
        {(logs ?? []).length > 0 && (
          <Card>
            <CardHeader><CardTitle>Work log</CardTitle></CardHeader>
            <CardContent>
              <ul className="grid gap-2 text-sm">
                {logs!.map((l) => (
                  <li key={l.id}>
                    <div className="flex items-center justify-between gap-2">
                      <span><span className="font-medium">{l.user?.full_name}</span> · {formatMinutes(l.time_spent_minutes)} · {formatDate(l.work_date)}</span>
                      {l.user_id === session.userId && (
                        <form action={deleteWorkLog.bind(null, l.id, projectId)}>
                          <button className="text-xs text-muted-foreground hover:text-destructive">Delete</button>
                        </form>
                      )}
                    </div>
                    <p className="text-muted-foreground">{l.description}</p>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right">{children}</span>
    </div>
  );
}
