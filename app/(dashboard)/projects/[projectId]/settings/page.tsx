import { getProjectContext } from "@/modules/projects/queries";
import { setProjectArchived } from "@/modules/projects/actions";
import { listActiveOrgMembers } from "@/modules/team/queries";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/dashboard/page-header";
import { ProjectForm } from "@/components/projects/project-form";

export default async function ProjectSettingsPage({ params }: PageProps<"/projects/[projectId]/settings">) {
  const { projectId } = await params;
  const { project, can, session } = await getProjectContext(projectId);
  if (!can.manage) return <EmptyState title="Only project managers can change project settings" />;

  const supabase = await createClient();
  const [{ data: clients }, members] = await Promise.all([
    supabase.from("clients").select("id, client_name").order("client_name"),
    listActiveOrgMembers(supabase, session.organization.id),
  ]);

  return (
    <div className="grid max-w-3xl gap-6">
      <Card>
        <CardHeader><CardTitle>Project details</CardTitle></CardHeader>
        <CardContent>
          <ProjectForm clients={clients ?? []} members={members} project={project} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{project.archived_at ? "Restore project" : "Archive project"}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {project.archived_at
              ? "Bring the project back into lists, reminders and reports."
              : "Archived projects disappear from lists, reminders and reports. Tasks, files and history are kept."}
          </p>
        </CardHeader>
        <CardContent>
          <form action={setProjectArchived.bind(null, project.id, !project.archived_at)}>
            <Button variant={project.archived_at ? "outline" : "destructive"} size="sm">
              {project.archived_at ? "Restore project" : "Archive project"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
