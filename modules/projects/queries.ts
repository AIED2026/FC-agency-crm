import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth/session";
import { canContributeToProject, canManageProject, hasAgencyAccess, type ProjectRole } from "@/lib/permissions";

/**
 * Loads a project the current user can see (RLS returns nothing otherwise ->
 * 404) along with the user's capabilities on it. Cached per request so the
 * project layout and its pages share one lookup.
 */
export const getProjectContext = cache(async (projectId: string) => {
  const session = await getSession();
  const supabase = await createClient();

  const [{ data: project }, { data: membership }] = await Promise.all([
    supabase
      .from("projects")
      .select("*, client:clients(id, client_name), manager:profiles!projects_project_manager_id_fkey(full_name, email)")
      .eq("id", projectId)
      .maybeSingle(),
    supabase
      .from("project_members")
      .select("role, can_view_ads, can_export_ads")
      .eq("project_id", projectId)
      .eq("user_id", session.userId)
      .maybeSingle(),
  ]);
  if (!project) notFound();

  const projectRole = (membership?.role ?? null) as ProjectRole | null;
  const agency = hasAgencyAccess(session.role);
  return {
    session,
    project,
    projectRole,
    can: {
      manage: canManageProject(session.role, projectRole),
      contribute: canContributeToProject(session.role, projectRole),
      viewAds: agency || !!membership?.can_view_ads,
      exportAds: agency || !!membership?.can_export_ads,
      grantAds: agency,
    },
  };
});

/** People who can be assigned work on a project: its members plus agency staff. */
export async function listProjectAssignees(projectId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("project_members")
    .select("user_id, role, profile:profiles!project_members_user_id_fkey(full_name, email)")
    .eq("project_id", projectId);
  return (data ?? [])
    .map((m) => ({ userId: m.user_id, role: m.role, name: m.profile?.full_name || m.profile?.email || "Unknown" }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Open projects the current user can log work against (contributor or above). */
export async function listLoggableProjects() {
  const session = await getSession();
  const supabase = await createClient();
  const OPEN = ["planning", "active", "on_hold"] as const;

  if (hasAgencyAccess(session.role)) {
    const { data } = await supabase.from("projects").select("id, project_name").in("status", OPEN).order("project_name");
    return data ?? [];
  }
  const { data } = await supabase
    .from("project_members")
    .select("project:projects!inner(id, project_name, status)")
    .eq("user_id", session.userId)
    .neq("role", "viewer")
    .in("project.status", OPEN);
  return (data ?? [])
    .map((m) => ({ id: m.project.id, project_name: m.project.project_name }))
    .sort((a, b) => a.project_name.localeCompare(b.project_name));
}
