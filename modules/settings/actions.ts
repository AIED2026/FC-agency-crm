"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSession } from "@/lib/auth/session";
import { isOrgAdmin } from "@/lib/permissions";
import { dbErrorToState, parseForm, type ActionState } from "@/lib/validation/forms";
import { organizationSchema, profileSchema } from "@/lib/validation/schemas";
import { syncIntegration } from "@/modules/integrations/sync";

export async function updateProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await getSession();
  const parsed = parseForm(profileSchema, formData);
  if (!parsed.success) return parsed.state;
  const { full_name, job_title, phone_e164, whatsapp_opt_in } = parsed.data;

  const supabase = await createClient();
  const { data: current } = await supabase.from("profiles").select("whatsapp_opt_in_at, phone_e164").eq("id", session.userId).single();
  // Consent is timestamped when given and withdrawn if the number changes.
  const keepConsent = current?.whatsapp_opt_in_at && current.phone_e164 === phone_e164;
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name,
      job_title: job_title ?? null,
      phone_e164: phone_e164 ?? null,
      whatsapp_opt_in_at: whatsapp_opt_in ? (keepConsent ? current!.whatsapp_opt_in_at : new Date().toISOString()) : null,
    })
    .eq("id", session.userId);
  if (error) return dbErrorToState(error);
  revalidatePath("/settings", "layout");
  return { ok: true, message: "Profile saved." };
}

export async function updateOrganization(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await getSession();
  if (!isOrgAdmin(session.role)) return { ok: false, message: "Only owners and admins can change organization settings." };
  const parsed = parseForm(organizationSchema, formData);
  if (!parsed.success) return parsed.state;

  const supabase = await createClient();
  const { error } = await supabase.from("organizations").update(parsed.data).eq("id", session.organization.id);
  if (error) return dbErrorToState(error);
  revalidatePath("/", "layout");
  return { ok: true, message: "Organization saved." };
}

/** Verifies the caller administers the integration's organization (RLS-checked read), returning its id. */
async function requireIntegrationAdmin(integrationId: string) {
  const session = await getSession();
  if (!isOrgAdmin(session.role)) throw new Error("Only owners and admins can manage integrations.");
  const id = z.guid().parse(integrationId);
  const supabase = await createClient();
  const { data } = await supabase.from("integrations").select("id, organization_id").eq("id", id).maybeSingle();
  if (!data || data.organization_id !== session.organization.id) throw new Error("Integration not found.");
  return { session, id: data.id };
}

export async function syncIntegrationNow(integrationId: string) {
  const { session, id } = await requireIntegrationAdmin(integrationId);
  after(() => syncIntegration(id, { trigger: "manual", triggeredBy: session.userId }).then(() => undefined));
  revalidatePath("/settings/integrations");
}

/** Deletes the stored credential from Vault and marks the integration disconnected. Synced data is kept. */
export async function disconnectIntegration(integrationId: string) {
  const { id } = await requireIntegrationAdmin(integrationId);
  const admin = createAdminClient();
  const { error } = await admin.rpc("delete_integration_secret", { p_integration_id: id });
  if (error) throw new Error("Could not disconnect the integration.");
  revalidatePath("/settings/integrations");
}
