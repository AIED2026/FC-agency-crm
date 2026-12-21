import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { setMemberStatus, updateMemberRole } from "@/modules/team/actions";
import { PageHeader } from "@/components/dashboard/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AutoSubmitSelect } from "@/components/ui/auto-submit-select";
import { InviteForm } from "@/components/team/invite-form";
import { isOrgAdmin, ORG_ROLE_LABELS, type OrgRole } from "@/lib/permissions";
import { Constants } from "@/lib/validation/constants";
import { formatDateTime, humanize } from "@/lib/utilities/format";

export const metadata = { title: "Team" };

const STATUS_TONE = { active: "green", invited: "amber", suspended: "red", removed: "neutral" } as const;

export default async function TeamPage() {
  const session = await getSession();
  const supabase = await createClient();
  const admin = isOrgAdmin(session.role);

  const { data: members } = await supabase
    .from("organization_members")
    .select("id, user_id, role, status, joined_at, profile:profiles!organization_members_user_id_fkey(full_name, email, job_title)")
    .eq("organization_id", session.organization.id)
    .order("created_at");

  // Owners can manage everyone; admins can manage everyone except owners. Nobody edits themselves.
  const canEdit = (userId: string, role: OrgRole) =>
    admin && userId !== session.userId && (role !== "owner" || session.role === "owner");
  const assignableRoles = Constants.org_role.filter((r) => r !== "owner" || session.role === "owner");

  return (
    <>
      <PageHeader title="Team" description={`${members?.length ?? 0} people in ${session.organization.name}`} />
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Joined</TableHead>
                {admin && <TableHead className="text-right">Access</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(members ?? []).map((m) => (
                <TableRow key={m.id}>
                  <TableCell>
                    <p className="font-medium">{m.profile?.full_name || m.profile?.email}{m.user_id === session.userId && <span className="text-muted-foreground"> (you)</span>}</p>
                    <p className="text-xs text-muted-foreground">{m.profile?.job_title ? `${m.profile.job_title} · ` : ""}{m.profile?.email}</p>
                  </TableCell>
                  <TableCell>
                    {canEdit(m.user_id, m.role) ? (
                      <form action={updateMemberRole.bind(null, m.id)}>
                        <AutoSubmitSelect name="role" defaultValue={m.role} className="h-8 w-44 text-xs" aria-label="Organization role">
                          {assignableRoles.map((r) => <option key={r} value={r}>{ORG_ROLE_LABELS[r]}</option>)}
                        </AutoSubmitSelect>
                      </form>
                    ) : (
                      ORG_ROLE_LABELS[m.role]
                    )}
                  </TableCell>
                  <TableCell><Badge tone={STATUS_TONE[m.status]}>{humanize(m.status)}</Badge></TableCell>
                  <TableCell className="text-muted-foreground">{formatDateTime(m.joined_at, session.organization.timezone)}</TableCell>
                  {admin && (
                    <TableCell className="text-right">
                      {canEdit(m.user_id, m.role) && m.status !== "invited" && (
                        <form action={setMemberStatus.bind(null, m.id)}>
                          <input type="hidden" name="status" value={m.status === "active" ? "suspended" : "active"} />
                          <Button size="sm" variant="ghost" className={m.status === "active" ? "text-destructive" : undefined}>
                            {m.status === "active" ? "Suspend" : "Reactivate"}
                          </Button>
                        </form>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
        {admin && (
          <Card className="h-fit">
            <CardHeader>
              <CardTitle>Invite an employee</CardTitle>
              <p className="text-sm text-muted-foreground">They&apos;ll get an email to set up their account.</p>
            </CardHeader>
            <CardContent><InviteForm /></CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
