import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/dashboard/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { ClientForm } from "@/components/clients/client-form";
import { updateClientRecord } from "@/modules/clients/actions";
import { listActiveOrgMembers } from "@/modules/team/queries";
import { canCreateProjects, canManageClients } from "@/lib/permissions";
import { formatDate } from "@/lib/utilities/format";

export default async function ClientPage({ params }: PageProps<"/clients/[clientId]">) {
  const { clientId } = await params;
  const session = await getSession();
  const supabase = await createClient();

  const { data: client } = await supabase.from("clients").select("*").eq("id", clientId).maybeSingle();
  if (!client) notFound();

  const [{ data: projects }, members] = await Promise.all([
    supabase.from("projects").select("id, project_name, service_type, status, deadline").eq("client_id", clientId).order("created_at", { ascending: false }),
    listActiveOrgMembers(supabase, session.organization.id),
  ]);

  return (
    <>
      <PageHeader
        title={client.client_name}
        description={[client.industry, client.website].filter(Boolean).join(" · ") || undefined}
        actions={canCreateProjects(session.role) && (
          <Link href={`/projects/new?client=${client.id}`} className={buttonVariants()}><Plus /> New project</Link>
        )}
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Projects</CardTitle></CardHeader>
          <CardContent>
            {(projects ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No projects you can see for this client.</p>
            ) : (
              <ul className="divide-y">
                {projects!.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div>
                      <Link href={`/projects/${p.id}`} className="text-sm font-medium hover:underline">{p.project_name}</Link>
                      <p className="text-xs text-muted-foreground">{p.service_type} · due {formatDate(p.deadline)}</p>
                    </div>
                    <StatusBadge value={p.status} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Contact</CardTitle></CardHeader>
          <CardContent className="grid gap-1 text-sm">
            <p>{client.contact_name ?? "—"}</p>
            {client.contact_email && <a href={`mailto:${client.contact_email}`} className="text-primary hover:underline">{client.contact_email}</a>}
            {client.contact_phone && <p className="text-muted-foreground">{client.contact_phone}</p>}
            <div className="mt-2"><StatusBadge value={client.status} /></div>
          </CardContent>
        </Card>
        {canManageClients(session.role) && (
          <Card className="lg:col-span-3">
            <CardHeader><CardTitle>Edit client</CardTitle></CardHeader>
            <CardContent>
              <ClientForm action={updateClientRecord.bind(null, client.id)} members={members} client={client} submitLabel="Save changes" />
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
