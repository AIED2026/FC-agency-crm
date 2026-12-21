import Link from "next/link";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { markAllNotificationsRead, markNotificationRead } from "@/modules/notifications/actions";
import { PageHeader, EmptyState } from "@/components/dashboard/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/utilities/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  const session = await getSession();
  const { filter } = await searchParams;
  const unreadOnly = filter === "unread";
  const supabase = await createClient();

  let query = supabase
    .from("notifications")
    .select("id, type, title, body, link, read_at, created_at, project:projects(project_name), actor:profiles!notifications_actor_id_fkey(full_name, email)")
    .eq("user_id", session.userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (unreadOnly) query = query.is("read_at", null);
  const { data: notifications } = await query;
  const hasUnread = (notifications ?? []).some((n) => !n.read_at);

  return (
    <>
      <PageHeader
        title="Notifications"
        description={<Link href="/settings/notifications" className="hover:underline">Choose what you get by email and WhatsApp</Link>}
        actions={
          <>
            <div className="flex rounded-md border p-0.5 text-sm">
              <Link href="/notifications" className={cn("rounded px-2.5 py-1", !unreadOnly && "bg-accent font-medium")}>All</Link>
              <Link href="/notifications?filter=unread" className={cn("rounded px-2.5 py-1", unreadOnly && "bg-accent font-medium")}>Unread</Link>
            </div>
            {hasUnread && (
              <form action={markAllNotificationsRead}>
                <Button variant="outline" size="sm">Mark all read</Button>
              </form>
            )}
          </>
        }
      />
      {(notifications ?? []).length === 0 ? (
        <EmptyState title={unreadOnly ? "You're all caught up" : "No notifications yet"}>
          Assignments, reviews, mentions and deadline reminders show up here.
        </EmptyState>
      ) : (
        <Card className="divide-y">
          {notifications!.map((n) => (
            <div key={n.id} className={cn("flex items-start gap-3 px-4 py-3", !n.read_at && "bg-accent/40")}>
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-primary")} aria-hidden />
              <div className="min-w-0 flex-1">
                {n.link ? (
                  <a href={`/api/notifications/${n.id}/open`} className="text-sm font-medium hover:underline">{n.title}</a>
                ) : (
                  <p className="text-sm font-medium">{n.title}</p>
                )}
                {n.body && <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{n.body}</p>}
                <p className="mt-1 text-xs text-muted-foreground">
                  {n.project?.project_name && <>{n.project.project_name} · </>}
                  {formatDateTime(n.created_at, session.organization.timezone)}
                </p>
              </div>
              {!n.read_at && (
                <form action={markNotificationRead.bind(null, n.id)}>
                  <Button variant="ghost" size="sm" className="text-xs text-muted-foreground">Mark read</Button>
                </form>
              )}
            </div>
          ))}
        </Card>
      )}
    </>
  );
}
