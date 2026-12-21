import type { Enums } from "@/types/database";

/**
 * UI-side mirror of the database access model (supabase/migrations/*_permissions_rls.sql).
 * These helpers only decide what to SHOW. The database's RLS policies and
 * triggers are the authority: never rely on these for security.
 */
export type OrgRole = Enums<"org_role">;
export type ProjectRole = Enums<"project_role">;

const AGENCY_ROLES: readonly OrgRole[] = ["owner", "admin", "operations_manager"];
const ADMIN_ROLES: readonly OrgRole[] = ["owner", "admin"];

/** Agency-level staff see every project in the organization and its ads data. */
export const hasAgencyAccess = (role: OrgRole | null | undefined) => !!role && AGENCY_ROLES.includes(role);

/** Owners and admins manage membership and can delete records. */
export const isOrgAdmin = (role: OrgRole | null | undefined) => !!role && ADMIN_ROLES.includes(role);

export const canCreateProjects = hasAgencyAccess;
export const canManageClients = hasAgencyAccess;

export function canManageProject(orgRole: OrgRole | null | undefined, projectRole: ProjectRole | null | undefined) {
  return hasAgencyAccess(orgRole) || projectRole === "project_manager";
}

export function canContributeToProject(orgRole: OrgRole | null | undefined, projectRole: ProjectRole | null | undefined) {
  return hasAgencyAccess(orgRole) || (!!projectRole && projectRole !== "viewer");
}

/** Only agency staff may grant or revoke advertising access on a project. */
export const canGrantAdsAccess = hasAgencyAccess;

export const ORG_ROLE_LABELS: Record<OrgRole, string> = {
  owner: "Owner",
  admin: "Admin",
  operations_manager: "Operations manager",
  member: "Member",
};

export const PROJECT_ROLE_LABELS: Record<ProjectRole, string> = {
  project_manager: "Project manager",
  specialist: "Specialist",
  contributor: "Contributor",
  viewer: "Viewer",
};
