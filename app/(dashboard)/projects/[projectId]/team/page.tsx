import { getProjectContext } from "@/modules/projects/queries";
import { removeProjectMember, updateProjectMember } from "@/modules/projects/actions";
import { listActiveOrgMembers } from "@/modules/team/queries";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AddMemberForm } from "@/components/projects/add-member-form";
import { Constants } from "@/lib/validation/constants";
import { PROJECT_ROLE_LABELS } from "@/lib/permissions";

export default async function ProjectTeamPage({ params }: PageProps<"/projects/[projectId]/team">) {
  const { projectId } = await params;
  const { can, session } = await getProjectContext(projectId);
  const supabase = await createClient();

  const [{ data: members }, orgMembers] = await Promise.all([
    supabase
      .from("project_members")
      .select("id, user_id, role, can_view_ads, can_export_ads, profile:profiles!project_members_user_id_fkey(full_name, email, job_title)")
      .eq("project_id", projectId)
      .order("created_at"),
    can.manage ? listActiveOrgMembers(supabase, session.organization.id) : Promise.resolve([]),
  ]);
  const memberIds = new Set((members ?? []).map((m) => m.user_id));
  const candidates = orgMembers.filter((m) => !memberIds.has(m.userId));

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
      <Card>
        <CardHeader>
          <CardTitle>Project team</CardTitle>
          <p className="text-sm text-muted-foreground">
            Agency owners, admins and operations managers can see every project without being listed here.
          </p>
        </CardHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Member</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Ads access</TableHead>
              {can.manage && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {(members ?? []).map((m) => {
              const editable = can.manage && (can.grantAds || m.user_id !== session.userId);
              const formId = `member-${m.id}`;
              return (
                <TableRow key={m.id}>
                  <TableCell>
                    <p className="font-medium">{m.profile?.full_name || m.profile?.email}</p>
                    <p className="text-xs text-muted-foreground">{m.profile?.job_title ?? m.profile?.email}</p>
                  </TableCell>
                  <TableCell>
                    {editable ? (
                      <Select form={formId} name="role" defaultValue={m.role} className="h-8 w-40 text-xs" aria-label="Project role">
                        {Constants.project_role.map((r) => <option key={r} value={r}>{PROJECT_ROLE_LABELS[r]}</option>)}
                      </Select>
                    ) : (
                      PROJECT_ROLE_LABELS[m.role]
                    )}
                  </TableCell>
                  <TableCell>
                    {editable && can.grantAds ? (
                      <div className="flex flex-col gap-1 text-xs">
                        <label className="flex items-center gap-1.5"><input form={formId} type="checkbox" name="can_view_ads" defaultChecked={m.can_view_ads} /> View</label>
                        <label className="flex items-center gap-1.5"><input form={formId} type="checkbox" name="can_export_ads" defaultChecked={m.can_export_ads} /> Export</label>
                      </div>
                    ) : (
                      <>
                        {/* Preserve current flags when a non-agency manager saves a role change. */}
                        {editable && m.can_view_ads && <input form={formId} type="hidden" name="can_view_ads" value="on" />}
                        {editable && m.can_export_ads && <input form={formId} type="hidden" name="can_export_ads" value="on" />}
                        {m.can_export_ads ? <Badge tone="green">View & export</Badge> : m.can_view_ads ? <Badge tone="blue">View</Badge> : <Badge>None</Badge>}
                      </>
                    )}
                  </TableCell>
                  {can.manage && (
                    <TableCell className="text-right">
                      {editable && (
                        <div className="flex justify-end gap-2">
                          <form id={formId} action={updateProjectMember.bind(null, m.id, projectId)}>
                            <input type="hidden" name="user_id" value={m.user_id} />
                            <Button size="sm" variant="outline">Save</Button>
                          </form>
                          <form action={removeProjectMember.bind(null, m.id, projectId)}>
                            <Button size="sm" variant="ghost" className="text-destructive">Remove</Button>
                          </form>
                        </div>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {(members ?? []).length === 0 && <CardContent><p className="text-sm text-muted-foreground">No one has been added yet.</p></CardContent>}
      </Card>
      {can.manage && (
        <Card className="h-fit">
          <CardHeader><CardTitle>Add member</CardTitle></CardHeader>
          <CardContent>
            {candidates.length === 0 ? (
              <p className="text-sm text-muted-foreground">Everyone in the organization is already on this project.</p>
            ) : (
              <AddMemberForm projectId={projectId} candidates={candidates} canGrantAds={can.grantAds} />
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
