import { getProjectContext } from "@/modules/projects/queries";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import { ActivityFeed, ACTIVITY_SELECT } from "@/components/activity/activity-feed";

export default async function ProjectActivityPage({ params }: PageProps<"/projects/[projectId]/activity">) {
  const { projectId } = await params;
  const { session } = await getProjectContext(projectId);
  const supabase = await createClient();
  const { data } = await supabase
    .from("activity_events")
    .select(ACTIVITY_SELECT)
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <Card>
      <CardContent className="p-5">
        <ActivityFeed items={data ?? []} timeZone={session.organization.timezone} />
      </CardContent>
    </Card>
  );
}
