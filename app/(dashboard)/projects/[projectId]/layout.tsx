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
      {project.archived_at && (
        <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          This project is archived. It is hidden from lists, reminders and reports.
        </p>
      )}
      <ProjectTabs projectId={project.id} showAds={can.viewAds} showSettings={can.manage} />
      {children}
    </>
  );
}
