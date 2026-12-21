import Link from "next/link";
import { Plus } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, EmptyState } from "@/components/dashboard/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { canCreateProjects } from "@/lib/permissions";
import { Constants } from "@/lib/validation/constants";
import { formatDate, humanize, todayIn } from "@/lib/utilities/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Projects" };

export default async function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  const { status } = await searchParams;
  const session = await getSession();
  const supabase = await createClient();
  const today = todayIn(session.organization.timezone);
  const filter = Constants.project_status.find((s) => s === status);

  let query = supabase
    .from("projects")
    .select("id, project_name, project_code, service_type, status, priority, deadline, client:clients(id, client_name), manager:profiles!projects_project_manager_id_fkey(full_name)")
    .is("archived_at", null)
    .order("deadline", { ascending: true, nullsFirst: false });
  if (filter) query = query.eq("status", filter);
  const { data: projects } = await query;

  return (
    <>
      <PageHeader
        title="Projects"
        actions={canCreateProjects(session.role) && (
          <Link href="/projects/new" className={buttonVariants()}><Plus /> New project</Link>
        )}
      />
      <div className="mb-4 flex flex-wrap gap-1.5">
        {[undefined, ...Constants.project_status].map((s) => (
          <Link
            key={s ?? "all"}
            href={s ? `/projects?status=${s}` : "/projects"}
            className={cn(buttonVariants({ variant: filter === s ? "secondary" : "ghost", size: "sm" }), filter === s && "font-semibold")}
          >
            {s ? humanize(s) : "All"}
          </Link>
        ))}
      </div>
      {(projects ?? []).length === 0 ? (
        <EmptyState title="No projects found">
          {canCreateProjects(session.role) ? "Create a project to get started." : "You haven't been added to any projects yet."}
        </EmptyState>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Project</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Service</TableHead>
                <TableHead>Manager</TableHead>
                <TableHead>Deadline</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {projects!.map((p) => {
                const late = p.deadline && p.deadline < today && ["planning", "active", "on_hold"].includes(p.status);
                return (
                  <TableRow key={p.id}>
                    <TableCell>
                      <Link href={`/projects/${p.id}`} className="font-medium hover:underline">{p.project_name}</Link>
                      {p.project_code && <span className="ml-2 text-xs text-muted-foreground">{p.project_code}</span>}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{p.client?.client_name}</TableCell>
                    <TableCell className="text-muted-foreground">{p.service_type}</TableCell>
                    <TableCell className="text-muted-foreground">{p.manager?.full_name ?? "—"}</TableCell>
                    <TableCell className={late ? "font-medium text-red-600" : "text-muted-foreground"}>{formatDate(p.deadline)}</TableCell>
                    <TableCell><StatusBadge value={p.priority} /></TableCell>
                    <TableCell><StatusBadge value={p.status} /></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </>
  );
}
