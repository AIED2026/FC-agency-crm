"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSession } from "@/lib/auth/session";
import { isOrgAdmin } from "@/lib/permissions";
import { dbErrorToState, parseForm, type ActionState } from "@/lib/validation/forms";
import { inviteSchema } from "@/lib/validation/schemas";
import { Constants } from "@/lib/validation/constants";
import { publicEnv } from "@/lib/env";

/**
 * Invite an employee. Creating the auth user needs the service role; the
 * membership row is then inserted with the ADMIN'S OWN client so RLS, the
 * role guard trigger and the activity log all apply as normal.
 */
export async function inviteMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!isOrgAdmin(session.role)) return { ok: false, message: "Only owners and admins can invite people." };

  const parsed = parseForm(inviteSchema, formData);
  if (!parsed.success) return parsed.state;
  const { email, full_name, role } = parsed.data;

  const admin = createAdminClient();
  let userId: string | undefined;

  const { data: existing } = await admin.from("profiles").select("id").ilike("email", email).maybeSingle();
  if (existing) {
    userId = existing.id;
  } else {
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { full_name },
      redirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/callback`,
    });
    if (error || !data.user) return { ok: false, message: "Could not send the invitation. Check the email address." };
    userId = data.user.id;
  }

  const supabase = await createClient();
  const { error } = await supabase.from("organization_members").insert({
    organization_id: session.organization.id,
    user_id: userId,
    role,
    status: "invited",
  });
  if (error) return dbErrorToState(error);

  revalidatePath("/team");
  return { ok: true, message: `Invitation sent to ${email}.` };
}

export async function updateMemberRole(memberId: string, formData: FormData) {
  await getSession();
  const role = z.enum(Constants.org_role).parse(formData.get("role"));
  const supabase = await createClient();
  const { error } = await supabase.from("organization_members").update({ role }).eq("id", memberId);
  if (error) throw new Error(dbErrorToState(error).message);
  revalidatePath("/team");
}

export async function setMemberStatus(memberId: string, formData: FormData) {
  await getSession();
  const status = z.enum(["active", "suspended"]).parse(formData.get("status"));
  const supabase = await createClient();
  const { error } = await supabase.from("organization_members").update({ status }).eq("id", memberId);
  if (error) throw new Error(dbErrorToState(error).message);
  revalidatePath("/team");
}
