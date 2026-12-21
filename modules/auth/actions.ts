"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { parseForm, type ActionState } from "@/lib/validation/forms";
import { signInSchema } from "@/lib/validation/schemas";
import { z } from "zod";
import { publicEnv } from "@/lib/env";

function safeNext(next: FormDataEntryValue | null) {
  const value = typeof next === "string" ? next : "";
  // Only allow same-site relative paths (no protocol-relative //evil.com).
  return value.startsWith("/") && !value.startsWith("//") ? value : "/overview";
}

export async function signIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(signInSchema, formData);
  if (!parsed.success) return parsed.state;

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { ok: false, message: "Incorrect email or password." };

  await supabase.rpc("accept_pending_invitations");
  redirect(safeNext(formData.get("next")));
}

export async function sendMagicLink(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(z.object({ email: z.email("Enter a valid email") }), formData);
  if (!parsed.success) return parsed.state;

  const supabase = await createClient();
  // Internal tool: never create accounts from the login page. Users are invited by admins.
  await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: { shouldCreateUser: false, emailRedirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/callback` },
  });
  // Same response whether or not the account exists (no user enumeration).
  return { ok: true, message: "If that email belongs to a team member, a sign-in link is on its way." };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
