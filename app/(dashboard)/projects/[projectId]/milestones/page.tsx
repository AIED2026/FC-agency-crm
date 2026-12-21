import { getProjectContext } from "@/modules/projects/queries";
import { setMilestoneStatus } from "@/modules/projects/actions";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { EmptyState } from "@/components/dashboard/page-header";
import { AutoSubmitSelect } from "@/components/ui/auto-submit-select";
import { MilestoneForm } from "@/components/projects/milestone-form";
import { Constants } from "@/lib/validation/constants";
import { formatDate, humanize, todayIn } from "@/lib/utilities/format";

export default async function MilestonesPage({ params }: PageProps<"/projects/[projectId]/milestones">) {
  const { projectId } = await params;
  const { can, session } = await getProjectContext(projectId);
  const supabase = await createClient();
  const today = todayIn(session.organization.timezone);
  const { data: milestones } = await supabase
    .from("project_milestones")
    .select("id, title, description, due_date, status")
    .eq("project_id", projectId)
    .order("due_date", { nullsFirst: false });

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
      {(milestones ?? []).length === 0 ? (
        <EmptyState title="No milestones yet">Track launches, deliveries and report dates here.</EmptyState>
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {milestones!.map((m) => {
              const late = m.due_date && m.due_date < today && !["completed", "cancelled"].includes(m.status);
              return (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-medium">{m.title}</p>
                    <p className={`text-sm ${late ? "font-medium text-red-600" : "text-muted-foreground"}`}>
                      {formatDate(m.due_date)}{late && " · overdue"}
                    </p>
                    {m.description && <p className="mt-1 text-sm text-muted-foreground">{m.description}</p>}
                  </div>
                  {can.manage ? (
                    <form action={setMilestoneStatus.bind(null, m.id, projectId)}>
                      <AutoSubmitSelect name="status" defaultValue={m.status} className="h-8 w-36 text-xs" aria-label="Milestone status">
                        {Constants.milestone_status.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
                      </AutoSubmitSelect>
                    </form>
                  ) : (
                    <StatusBadge value={m.status} />
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
      {can.manage && (
        <Card className="h-fit">
          <CardHeader><CardTitle>New milestone</CardTitle></CardHeader>
          <CardContent><MilestoneForm projectId={projectId} /></CardContent>
        </Card>
      )}
    </div>
  );
}
