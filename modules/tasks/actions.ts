"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth/session";
import { dbErrorToState, parseForm, type ActionState } from "@/lib/validation/forms";
import { checklistItemSchema, commentSchema, taskSchema, taskStatusSchema, workLogSchema } from "@/lib/validation/schemas";
import { extractMentions } from "./mentions";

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

  // Mentions are parsed here so the notifications module can fan them out
  // once its specification is available.
  void extractMentions(parsed.data.comment);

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
