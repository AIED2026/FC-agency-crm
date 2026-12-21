import Link from "next/link";
import { formatDateTime, humanize } from "@/lib/utilities/format";

export type ActivityItem = {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  project_id: string | null;
  metadata: unknown;
  new_values: unknown;
  created_at: string;
  actor: { full_name: string; email: string } | null;
  project?: { project_name: string } | null;
};

const VERBS: Record<string, string> = {
  "task.created": "created task",
  "task.completed": "completed task",
  "task.reassigned": "reassigned task",
  "task.deadline_changed": "changed the deadline of",
  "task.status_changed": "changed the status of",
  "task.updated": "updated task",
  "task.deleted": "deleted task",
  "project.created": "created project",
  "project.status_changed": "changed the status of project",
  "project.deadline_changed": "changed the deadline of project",
  "project.archived": "archived project",
  "project.updated": "updated project",
  "project_member.added": "added a member to",
  "project_member.removed": "removed a member from",
  "project_member.updated": "changed member access on",
  "comment.added": "commented on",
  "comment.edited": "edited a comment on",
  "comment.deleted": "deleted a comment on",
  "file.uploaded": "uploaded",
  "file.deleted": "deleted file",
  "milestone.created": "added milestone",
  "milestone.completed": "completed milestone",
  "milestone.updated": "updated milestone",
  "ad_account.connected": "connected an ad account to",
  "ad_account.disconnected": "disconnected an ad account from",
  "client.created": "added client",
  "client.updated": "updated client",
  "organization_member.created": "invited a team member",
  "organization_member.updated": "changed a team member's access",
};

function describe(item: ActivityItem) {
  const meta = (item.metadata ?? {}) as { title?: string };
  const verb = VERBS[item.action] ?? humanize(item.action.replace(".", " "));
  const subject = meta.title ?? item.project?.project_name ?? "";
  const status = (item.new_values as { status?: string } | null)?.status;
  return { verb, subject, extra: item.action.endsWith("status_changed") && status ? `→ ${humanize(status)}` : "" };
}

export function ActivityFeed({ items, timeZone }: { items: ActivityItem[]; timeZone: string }) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">No activity yet.</p>;
  return (
    <ol className="grid gap-3">
      {items.map((item) => {
        const { verb, subject, extra } = describe(item);
        const taskId = item.entity_type === "task" ? item.entity_id : (item.metadata as { task_id?: string })?.task_id;
        const href = item.project_id ? (taskId ? `/projects/${item.project_id}/tasks/${taskId}` : `/projects/${item.project_id}`) : null;
        return (
          <li key={item.id} className="text-sm">
            <span className="font-medium">{item.actor?.full_name || item.actor?.email || "System"}</span>{" "}
            <span className="text-muted-foreground">{verb}</span>{" "}
            {href ? <Link href={href} className="font-medium hover:underline">{subject}</Link> : <span className="font-medium">{subject}</span>}{" "}
            {extra && <span className="text-muted-foreground">{extra}</span>}
            <div className="text-xs text-muted-foreground">
              {formatDateTime(item.created_at, timeZone)}
              {item.project && item.entity_type !== "project" ? ` · ${item.project.project_name}` : ""}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Columns to select for the feed (activity_events has two FKs to profiles/projects, so name them). */
export const ACTIVITY_SELECT =
  "id, action, entity_type, entity_id, project_id, metadata, new_values, created_at, actor:profiles!activity_events_actor_id_fkey(full_name, email), project:projects!activity_events_project_id_fkey(project_name)" as const;
