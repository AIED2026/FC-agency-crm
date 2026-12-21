import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/dashboard/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { ClientForm } from "@/components/clients/client-form";
import { createClientRecord } from "@/modules/clients/actions";
import { listActiveOrgMembers } from "@/modules/team/queries";
import { canManageClients } from "@/lib/permissions";

export const metadata = { title: "New client" };

export default async function NewClientPage() {
  const session = await getSession();
  if (!canManageClients(session.role)) redirect("/clients");
  const members = await listActiveOrgMembers(await createClient(), session.organization.id);

  return (
    <div className="max-w-3xl">
      <PageHeader title="New client" />
      <Card>
        <CardContent className="p-6">
          <ClientForm action={createClientRecord} members={members} submitLabel="Create client" />
        </CardContent>
      </Card>
    </div>
  );
}
