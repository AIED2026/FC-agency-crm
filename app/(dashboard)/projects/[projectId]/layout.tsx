import Link from "next/link";
import { getProjectContext } from "@/modules/projects/queries";
import { updateProjectStatus } from "@/modules/projects/actions";
import { ProjectTabs } from "@/components/projects/project-tabs";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { AutoSubmitSelect } from "@/components/ui/auto-submit-select";
import { Constants } from "@/lib/validation/constants";
import { humanize } from "@/lib/utilities/format";

export default async function ProjectLayout({ children, params }: LayoutProps<"/projects/[projectId]">) {
  const { projectId } = await params;
  const { project, can } = await getProjectContext(projectId);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">
            <Link href={`/clients/${project.client?.id}`} className="hover:underline">{project.client?.client_name}</Link>
            {" · "}{project.service_type}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">{project.project_name}</h1>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge value={project.priority} />
          {can.manage ? (
            <form action={updateProjectStatus.bind(null, project.id)}>
              <AutoSubmitSelect name="status" defaultValue={project.status} aria-label="Project status" className="w-40">
                {Constants.project_status.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
              </AutoSubmitSelect>
            </form>
          ) : (
            <StatusBadge value={project.status} />
          )}
        </div>
      </div>
      <ProjectTabs projectId={project.id} showAds={can.viewAds} />
      {children}
    </>
  );
}
