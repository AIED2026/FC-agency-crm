import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/dashboard/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { ProjectForm } from "@/components/projects/project-form";
import { listActiveOrgMembers } from "@/modules/team/queries";
import { canCreateProjects } from "@/lib/permissions";

export const metadata = { title: "New project" };

export default async function NewProjectPage({ searchParams }: PageProps<"/projects/new">) {
  const session = await getSession();
  if (!canCreateProjects(session.role)) redirect("/projects");
  const { client } = await searchParams;
  const supabase = await createClient();

  const [{ data: clients }, members] = await Promise.all([
    supabase.from("clients").select("id, client_name").in("status", ["active", "paused"]).order("client_name"),
    listActiveOrgMembers(supabase, session.organization.id),
  ]);

  return (
    <div className="max-w-3xl">
      <PageHeader title="New project" />
      <Card>
        <CardContent className="p-6">
          {(clients ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Add an active client first. <Link href="/clients/new" className="text-primary hover:underline">New client</Link>
            </p>
          ) : (
            <ProjectForm clients={clients!} members={members} defaultClientId={typeof client === "string" ? client : undefined} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
