import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { signOut } from "@/modules/auth/actions";
import { NavLinks, SidebarNav } from "@/components/dashboard/sidebar-nav";
import { ORG_ROLE_LABELS } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { UnreadBadge } from "@/components/notifications/unread-badge";

/**
 * The navigation is a static shell; anything that depends on the signed-in
 * user streams in behind <Suspense> (Cache Components). Pages are wrapped by
 * ./loading.tsx, which is their Suspense boundary.
 */
const MOBILE_NAV = "flex gap-1 overflow-x-auto [&_a]:shrink-0";

const badges = {
  "/notifications": (
    <Suspense fallback={null}>
      <UnreadCount />
    </Suspense>
  ),
};

export default function DashboardLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r bg-sidebar p-3 md:flex">
        <div className="mb-4 px-2.5 pt-1">
          <Suspense fallback={<div className="h-5 w-32 animate-pulse rounded bg-muted" />}>
            <OrgName />
          </Suspense>
          <p className="text-xs text-muted-foreground">Agency CRM</p>
        </div>
        <Suspense fallback={<NavLinks />}>
          <SidebarNav badges={badges} />
        </Suspense>
        <div className="mt-auto border-t pt-3">
          <Suspense fallback={<div className="mx-2.5 h-9 animate-pulse rounded bg-muted" />}>
            <CurrentUser />
          </Suspense>
          <form action={signOut} className="mt-2">
            <button className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground">
              <LogOut className="size-4" /> Sign out
            </button>
          </form>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="border-b bg-sidebar px-3 py-2 md:hidden">
          <div className="px-1 pb-1">
            <Suspense fallback={<div className="h-5 w-32 animate-pulse rounded bg-muted" />}>
              <OrgName />
            </Suspense>
          </div>
          <Suspense fallback={<NavLinks className={MOBILE_NAV} />}>
            <SidebarNav className={MOBILE_NAV} badges={badges} />
          </Suspense>
        </header>
        <main className="px-4 py-6 md:px-8">{children}</main>
      </div>
    </div>
  );
}

async function OrgName() {
  const session = await getSession();
  return <p className="truncate text-sm font-semibold">{session.organization.name}</p>;
}

async function CurrentUser() {
  const session = await getSession();
  return (
    <div className="px-2.5">
      <p className="truncate text-sm font-medium">{session.fullName}</p>
      <p className="truncate text-xs text-muted-foreground">{ORG_ROLE_LABELS[session.role]}</p>
    </div>
  );
}

async function UnreadCount() {
  const session = await getSession();
  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", session.userId)
    .is("read_at", null);
  return <UnreadBadge userId={session.userId} initial={count ?? 0} />;
}
