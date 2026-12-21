"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth/session";
import { dbErrorToState, parseForm, type ActionState } from "@/lib/validation/forms";
import { clientSchema } from "@/lib/validation/schemas";

export async function createClientRecord(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await getSession();
  const parsed = parseForm(clientSchema, formData);
  if (!parsed.success) return parsed.state;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clients")
    .insert({ ...parsed.data, organization_id: session.organization.id })
    .select("id")
    .single();
  if (error) return dbErrorToState(error);

  revalidatePath("/clients");
  redirect(`/clients/${data.id}`);
}

export async function updateClientRecord(clientId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  await getSession();
  const parsed = parseForm(clientSchema, formData);
  if (!parsed.success) return parsed.state;

  const supabase = await createClient();
  const { error } = await supabase.from("clients").update(parsed.data).eq("id", clientId);
  if (error) return dbErrorToState(error);

  revalidatePath(`/clients/${clientId}`);
  return { ok: true, message: "Client updated." };
}
