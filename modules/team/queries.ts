import "server-only";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Active members of the organization, for pickers (account manager, assignee, …). */
export async function listActiveOrgMembers(supabase: Client, organizationId: string) {
  const { data } = await supabase
    .from("organization_members")
    .select("user_id, role, profile:profiles!organization_members_user_id_fkey(full_name, email, job_title)")
    .eq("organization_id", organizationId)
    .eq("status", "active");
  return (data ?? [])
    .map((m) => ({
      userId: m.user_id,
      role: m.role,
      name: m.profile?.full_name || m.profile?.email || "Unknown",
      email: m.profile?.email ?? "",
      jobTitle: m.profile?.job_title ?? null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export type OrgMemberOption = Awaited<ReturnType<typeof listActiveOrgMembers>>[number];
