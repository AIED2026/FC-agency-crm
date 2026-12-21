import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { OrgRole } from "@/lib/permissions";

export const ORG_COOKIE = "crm_org";

export type SessionContext = {
  userId: string;
  email: string;
  fullName: string;
  organization: { id: string; name: string; slug: string; timezone: string; currency: string };
  role: OrgRole;
  memberships: { organizationId: string; name: string; role: OrgRole }[];
};

/**
 * Resolves the signed-in user and their active organization once per request.
 * Redirects to /login when signed out and to /no-access when the user has no
 * active membership.
 */
export const getSession = cache(async (): Promise<SessionContext> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) redirect("/login");

  const [{ data: profile }, { data: memberships }] = await Promise.all([
    supabase.from("profiles").select("full_name, email").eq("id", userId).single(),
    supabase
      .from("organization_members")
      .select("role, organization:organizations(id, name, slug, timezone, currency)")
      .eq("user_id", userId)
      .eq("status", "active"),
  ]);

  const active = (memberships ?? []).filter((m) => m.organization);
  if (active.length === 0) redirect("/no-access");

  const preferred = (await cookies()).get(ORG_COOKIE)?.value;
  const current = active.find((m) => m.organization!.id === preferred) ?? active[0];

  return {
    userId,
    email: profile?.email ?? "",
    fullName: profile?.full_name || profile?.email || "",
    organization: current.organization!,
    role: current.role,
    memberships: active.map((m) => ({ organizationId: m.organization!.id, name: m.organization!.name, role: m.role })),
  };
});
