"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth/session";
import { dbErrorToState, parseForm, type ActionState } from "@/lib/validation/forms";
import { milestoneSchema, projectMemberSchema, projectSchema } from "@/lib/validation/schemas";
import { Constants } from "@/lib/validation/constants";

export async function createProject(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await getSession();
  const parsed = parseForm(projectSchema, formData);
  if (!parsed.success) return parsed.state;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .insert({ ...parsed.data, organization_id: session.organization.id })
    .select("id")
    .single();
  if (error) return dbErrorToState(error);

  revalidatePath("/projects");
  redirect(`/projects/${data.id}`);
}

export async function updateProjectStatus(projectId: string, formData: FormData) {
  await getSession();
  const status = z.enum(Constants.project_status).parse(formData.get("status"));
  const supabase = await createClient();
  const { error } = await supabase.from("projects").update({ status }).eq("id", projectId);
  if (error) throw new Error(dbErrorToState(error).message);
  revalidatePath(`/projects/${projectId}`);
}

export async function addProjectMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getSession();
  const parsed = parseForm(projectMemberSchema, formData);
  if (!parsed.success) return parsed.state;

  const supabase = await createClient();
  const { error } = await supabase.from("project_members").insert(parsed.data);
  if (error) return dbErrorToState(error);

  revalidatePath(`/projects/${parsed.data.project_id}/team`);
  return { ok: true, message: "Member added." };
}

export async function updateProjectMember(memberId: string, projectId: string, formData: FormData) {
  await getSession();
  const parsed = projectMemberSchema.safeParse({
    project_id: projectId,
    user_id: formData.get("user_id"),
    role: formData.get("role"),
    can_view_ads: formData.get("can_view_ads") ?? undefined,
    can_export_ads: formData.get("can_export_ads") ?? undefined,
  });
  if (!parsed.success) throw new Error("Invalid member settings");

  const { role, can_view_ads, can_export_ads } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("project_members")
    .update({ role, can_view_ads, can_export_ads })
    .eq("id", memberId);
  if (error) throw new Error(dbErrorToState(error).message);
  revalidatePath(`/projects/${projectId}/team`);
}

export async function removeProjectMember(memberId: string, projectId: string) {
  await getSession();
  const supabase = await createClient();
  const { error } = await supabase.from("project_members").delete().eq("id", memberId);
  if (error) throw new Error(dbErrorToState(error).message);
  revalidatePath(`/projects/${projectId}/team`);
}

export async function createMilestone(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await getSession();
  const parsed = parseForm(milestoneSchema, formData);
  if (!parsed.success) return parsed.state;

  const supabase = await createClient();
  const { error } = await supabase
    .from("project_milestones")
    .insert({ ...parsed.data, organization_id: session.organization.id, created_by: session.userId });
  if (error) return dbErrorToState(error);

  revalidatePath(`/projects/${parsed.data.project_id}/milestones`);
  return { ok: true, message: "Milestone added." };
}

export async function setMilestoneStatus(milestoneId: string, projectId: string, formData: FormData) {
  await getSession();
  const status = z.enum(Constants.milestone_status).parse(formData.get("status"));
  const supabase = await createClient();
  const { error } = await supabase.from("project_milestones").update({ status }).eq("id", milestoneId);
  if (error) throw new Error(dbErrorToState(error).message);
  revalidatePath(`/projects/${projectId}/milestones`);
}

const mapSchema = z.object({ project_id: z.guid(), ad_account_id: z.guid() });

/** Explicitly map an ad account to a project (agency staff only; enforced by RLS). */
export async function mapAdAccount(formData: FormData) {
  await getSession();
  const parsed = mapSchema.parse({ project_id: formData.get("project_id"), ad_account_id: formData.get("ad_account_id") });
  const supabase = await createClient();
  const { error } = await supabase.from("project_ad_accounts").insert(parsed);
  if (error) throw new Error(dbErrorToState(error).message);
  revalidatePath(`/projects/${parsed.project_id}/ads`);
}

export async function unmapAdAccount(mappingId: string, projectId: string) {
  await getSession();
  const supabase = await createClient();
  const { error } = await supabase.from("project_ad_accounts").delete().eq("id", mappingId);
  if (error) throw new Error(dbErrorToState(error).message);
  revalidatePath(`/projects/${projectId}/ads`);
}

export async function updateProject(projectId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  await getSession();
  const parsed = parseForm(projectSchema, formData);
  if (!parsed.success) return parsed.state;
  const d = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from("projects")
    .update({
      ...d,
      project_code: d.project_code ?? null,
      description: d.description ?? null,
      start_date: d.start_date ?? null,
      deadline: d.deadline ?? null,
      project_manager_id: d.project_manager_id ?? null,
    })
    .eq("id", projectId);
  if (error) return dbErrorToState(error);

  revalidatePath(`/projects/${projectId}`, "layout");
  revalidatePath("/projects");
  return { ok: true, message: "Project updated." };
}

/** Archiving hides a project from lists and reports; it keeps all history. */
export async function setProjectArchived(projectId: string, archived: boolean) {
  await getSession();
  const supabase = await createClient();
  const { error } = await supabase
    .from("projects")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", projectId);
  if (error) throw new Error(dbErrorToState(error).message);
  revalidatePath(`/projects/${projectId}`, "layout");
  revalidatePath("/projects");
}
