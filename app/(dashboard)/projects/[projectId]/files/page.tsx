import Link from "next/link";
import { getProjectContext } from "@/modules/projects/queries";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileUpload } from "@/components/files/file-upload";
import { ATTACHMENT_SELECT, AttachmentList } from "@/components/files/attachment-list";
import { cn } from "@/lib/utils";

const KINDS = [
  { key: "all", label: "All" },
  { key: "document", label: "Documents" },
  { key: "creative", label: "Creatives" },
  { key: "report", label: "Reports" },
  { key: "task", label: "Task files" },
] as const;

export default async function ProjectFilesPage({ params, searchParams }: PageProps<"/projects/[projectId]/files">) {
  const { projectId } = await params;
  const { kind } = await searchParams;
  const { can, session } = await getProjectContext(projectId);
  const active = KINDS.find((k) => k.key === kind)?.key ?? "all";
  const supabase = await createClient();

  let query = supabase.from("attachments").select(`${ATTACHMENT_SELECT}, entity_id`).eq("project_id", projectId).order("created_at", { ascending: false }).limit(200);
  if (active === "document") query = query.in("entity_type", ["document", "project"]);
  else if (active !== "all") query = query.eq("entity_type", active);
  const { data: files } = await query;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>Files</CardTitle>
          {can.contribute && (
            <FileUpload organizationId={session.organization.id} projectId={projectId} entityType="document" entityId={projectId} chooseKind />
          )}
        </div>
        <div className="mt-2 flex flex-wrap gap-1 text-sm">
          {KINDS.map((k) => (
            <Link
              key={k.key}
              href={k.key === "all" ? `/projects/${projectId}/files` : `/projects/${projectId}/files?kind=${k.key}`}
              className={cn("rounded-md px-2.5 py-1 text-muted-foreground hover:bg-accent", active === k.key && "bg-accent font-medium text-foreground")}
            >
              {k.label}
            </Link>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        <AttachmentList files={files ?? []} projectId={projectId} userId={session.userId} canManage={can.manage} timeZone={session.organization.timezone} showKind />
        <p className="mt-3 text-xs text-muted-foreground">Files are private to this project&apos;s team. Links expire after a minute. Up to 50 MB per file.</p>
      </CardContent>
    </Card>
  );
}
