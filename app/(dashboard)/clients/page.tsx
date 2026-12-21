import Link from "next/link";
import { Plus } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, EmptyState } from "@/components/dashboard/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { canManageClients } from "@/lib/permissions";

export const metadata = { title: "Clients" };

export default async function ClientsPage() {
  const session = await getSession();
  const supabase = await createClient();
  const { data: clients } = await supabase
    .from("clients")
    .select("id, client_name, client_code, industry, status, account_manager:profiles!clients_account_manager_id_fkey(full_name), projects(count)")
    .order("client_name");

  return (
    <>
      <PageHeader
        title="Clients"
        description="Clients you can see, with their project counts."
        actions={canManageClients(session.role) && (
          <Link href="/clients/new" className={buttonVariants()}><Plus /> New client</Link>
        )}
      />
      {(clients ?? []).length === 0 ? (
        <EmptyState title="No clients yet">
          {canManageClients(session.role) ? "Add your first client to start creating projects." : "You aren't assigned to any client projects."}
        </EmptyState>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Client</TableHead>
                <TableHead>Industry</TableHead>
                <TableHead>Account manager</TableHead>
                <TableHead className="text-right">Projects</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {clients!.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <Link href={`/clients/${c.id}`} className="font-medium hover:underline">{c.client_name}</Link>
                    {c.client_code && <span className="ml-2 text-xs text-muted-foreground">{c.client_code}</span>}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{c.industry ?? "—"}</TableCell>
                  <TableCell className="text-muted-foreground">{c.account_manager?.full_name ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{c.projects?.[0]?.count ?? 0}</TableCell>
                  <TableCell><StatusBadge value={c.status} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </>
  );
}
