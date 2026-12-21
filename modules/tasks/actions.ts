"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth/session";
import { dbErrorToState, parseForm, type ActionState } from "@/lib/validation/forms";
import {
  attachmentSchema, checklistItemSchema, commentSchema, reviewSchema, taskSchema, taskStatusSchema, taskUpdateSchema, workLogSchema,
} from "@/lib/validation/schemas";

function revalidateTask(projectId: string, taskId?: string) {
  revalidatePath(`/projects/${projectId}/tasks`);
  if (taskId) revalidatePath(`/projects/${projectId}/tasks/${taskId}`);
  revalidatePath("/my-work");
  revalidatePath("/overview");
}

export async function createTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await getSession();
  const parsed = parseForm(taskSchema, formData);
  if (!parsed.success) return parsed.state;

  const supabase = await createClient();
  const { error } = await supabase
    .from("tasks")
    .insert({ ...parsed.data, organization_id: session.organization.id });
  if (error) return dbErrorToState(error);

  revalidateTask(parsed.data.project_id);
  return { ok: true, message: "Task created." };
}

export async function updateTaskStatus(formData: FormData) {
  await getSession();
  const parsed = taskStatusSchema.parse({ task_id: formData.get("task_id"), status: formData.get("status") });
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .update({ status: parsed.status })
    .eq("id", parsed.task_id)
    .select("project_id")
    .single();
  if (error) throw new Error(dbErrorToState(error).message);
  revalidateTask(data.project_id, parsed.task_id);
}

export async function addComment(projectId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await getSession();
  const parsed = parseForm(commentSchema, formData);
  if (!parsed.success) return parsed.state;

  const supabase = await createClient();
  const { error } = await supabase.from("task_comments").insert({ ...parsed.data, user_id: session.userId });
  if (error) return dbErrorToState(error);

  // @mentions are resolved and notified by the database (private.fanout_activity).
  revalidateTask(projectId, parsed.data.task_id);
  return { ok: true };
}

export async function deleteComment(commentId: string, projectId: string, taskId: string) {
  await getSession();
  const supabase = await createClient();
  const { error } = await supabase
    .from("task_comments")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", commentId);
  if (error) throw new Error(dbErrorToState(error).message);
  revalidateTask(projectId, taskId);
}

export async function addChecklistItem(projectId: string, formData: FormData) {
  await getSession();
  const parsed = checklistItemSchema.parse({ task_id: formData.get("task_id"), title: formData.get("title") });
  const supabase = await createClient();
  const { count } = await supabase
    .from("task_checklist_items")
    .select("id", { count: "exact", head: true })
    .eq("task_id", parsed.task_id);
  const { error } = await supabase.from("task_checklist_items").insert({ ...parsed, position: count ?? 0 });
  if (error) throw new Error(dbErrorToState(error).message);
  revalidateTask(projectId, parsed.task_id);
}

export async function toggleChecklistItem(itemId: string, completed: boolean, projectId: string, taskId: string) {
  await getSession();
  const supabase = await createClient();
  const { error } = await supabase.from("task_checklist_items").update({ is_completed: completed }).eq("id", itemId);
  if (error) throw new Error(dbErrorToState(error).message);
  revalidateTask(projectId, taskId);
}

export async function logWork(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await getSession();
  const parsed = parseForm(workLogSchema, formData);
  if (!parsed.success) return parsed.state;

  const supabase = await createClient();
  const { error } = await supabase
    .from("work_logs")
    .insert({ ...parsed.data, organization_id: session.organization.id, user_id: session.userId });
  if (error) return dbErrorToState(error);

  revalidatePath("/my-work");
  revalidatePath(`/projects/${parsed.data.project_id}`);
  return { ok: true, message: "Work logged." };
}

export async function updateTask(projectId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  await getSession();
  const parsed = parseForm(taskUpdateSchema, formData);
  if (!parsed.success) return parsed.state;
  const { task_id, ...fields } = parsed.data;

  const supabase = await createClient();
  // Optional fields left blank are cleared, not ignored.
  const { error } = await supabase
    .from("tasks")
    .update({
      ...fields,
      description: fields.description ?? null,
      assigned_to: fields.assigned_to ?? null,
      reviewer_id: fields.reviewer_id ?? null,
      start_date: fields.start_date ?? null,
      due_date: fields.due_date ?? null,
      estimated_hours: fields.estimated_hours ?? null,
    })
    .eq("id", task_id)
    .eq("project_id", projectId);
  if (error) return dbErrorToState(error);

  revalidateTask(projectId, task_id);
  return { ok: true, message: "Task updated." };
}

export async function deleteTask(taskId: string, projectId: string) {
  await getSession();
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").delete().eq("id", taskId).eq("project_id", projectId);
  if (error) throw new Error(dbErrorToState(error).message);
  revalidateTask(projectId);
  redirect(`/projects/${projectId}/tasks`);
}

export async function submitReview(projectId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  await getSession();
  const parsed = parseForm(reviewSchema, formData);
  if (!parsed.success) return parsed.state;

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_task_review", {
    p_task_id: parsed.data.task_id,
    p_decision: parsed.data.decision,
    p_feedback: parsed.data.feedback,
    p_send_for_approval: parsed.data.send_for_approval,
  });
  if (error) return dbErrorToState(error);

  revalidateTask(projectId, parsed.data.task_id);
  return { ok: true, message: "Review submitted." };
}

/**
 * Records a file the browser already uploaded to Storage (the upload itself is
 * authorised by the storage policies). If the row can't be saved, the orphaned
 * object is removed so Storage and the attachments table stay in step.
 */
export async function recordAttachment(input: z.input<typeof attachmentSchema>): Promise<ActionState> {
  const session = await getSession();
  const parsed = attachmentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Invalid file details." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("attachments")
    .insert({ ...parsed.data, organization_id: session.organization.id, uploaded_by: session.userId });
  if (error) {
    await supabase.storage.from("project-files").remove([parsed.data.storage_path]);
    return dbErrorToState(error);
  }
  revalidatePath(`/projects/${parsed.data.project_id}`, "layout");
  return { ok: true };
}

export async function deleteAttachment(attachmentId: string, projectId: string) {
  await getSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attachments")
    .delete()
    .eq("id", attachmentId)
    .select("storage_path")
    .maybeSingle();
  if (error) throw new Error(dbErrorToState(error).message);
  if (data) await supabase.storage.from("project-files").remove([data.storage_path]);
  revalidatePath(`/projects/${projectId}`, "layout");
}

export async function deleteWorkLog(workLogId: string, projectId: string) {
  await getSession();
  const supabase = await createClient();
  const { error } = await supabase.from("work_logs").delete().eq("id", workLogId);
  if (error) throw new Error(dbErrorToState(error).message);
  revalidatePath("/my-work");
  revalidatePath(`/projects/${projectId}`, "layout");
}
