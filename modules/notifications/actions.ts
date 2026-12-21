"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth/session";
import { dbErrorToState, type ActionState } from "@/lib/validation/forms";
import { NOTIFICATION_TYPES } from "./catalog";

export async function markNotificationRead(notificationId: string) {
  await getSession();
  const supabase = await createClient();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", notificationId).is("read_at", null);
  revalidatePath("/notifications");
}

export async function markAllNotificationsRead() {
  const session = await getSession();
  const supabase = await createClient();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", session.userId).is("read_at", null);
  revalidatePath("/notifications");
}

const typeEnum = z.enum(NOTIFICATION_TYPES.map((t) => t.type) as [string, ...string[]]);

/** Saves the whole preferences matrix: one checkbox per (type, channel), named `<type>:<channel>`. */
export async function savePreferences(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await getSession();
  const rows = NOTIFICATION_TYPES.map(({ type }) => ({
    user_id: session.userId,
    type: typeEnum.parse(type),
    in_app: formData.get(`${type}:in_app`) === "on",
    email: formData.get(`${type}:email`) === "on",
    whatsapp: formData.get(`${type}:whatsapp`) === "on",
  }));
  const supabase = await createClient();
  const { error } = await supabase.from("notification_preferences").upsert(rows, { onConflict: "user_id,type" });
  if (error) return dbErrorToState(error);
  revalidatePath("/settings/notifications");
  return { ok: true, message: "Preferences saved." };
}
