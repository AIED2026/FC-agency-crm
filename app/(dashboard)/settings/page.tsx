import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/dashboard/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { hasAgencyAccess } from "@/lib/permissions";
import { formatDateTime, humanize } from "@/lib/utilities/format";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const session = await getSession();
  const supabase = await createClient();
  const { data: integrations } = hasAgencyAccess(session.role)
    ? await supabase
        .from("integrations")
        // secret_ref is deliberately not selectable by users; list columns explicitly.
        .select("id, provider, display_name, connection_status, last_verified_at, last_error")
        .order("provider")
    : { data: null };

  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid max-w-3xl gap-6">
        <Card>
          <CardHeader><CardTitle>Organization</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid gap-2 text-sm sm:grid-cols-3">
              <div><dt className="text-muted-foreground">Name</dt><dd>{session.organization.name}</dd></div>
              <div><dt className="text-muted-foreground">Timezone</dt><dd>{session.organization.timezone}</dd></div>
              <div><dt className="text-muted-foreground">Currency</dt><dd>{session.organization.currency}</dd></div>
            </dl>
          </CardContent>
        </Card>
        {integrations && (
          <Card>
            <CardHeader>
              <CardTitle>Integrations</CardTitle>
              <p className="text-sm text-muted-foreground">Google Ads and Meta are connected read-only. OAuth connection flows are next.</p>
            </CardHeader>
            <CardContent>
              {integrations.length === 0 ? (
                <p className="text-sm text-muted-foreground">No integrations connected yet.</p>
              ) : (
                <ul className="divide-y">
                  {integrations.map((i) => (
                    <li key={i.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div>
                        <p className="font-medium">{i.display_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {humanize(i.provider)} · verified {formatDateTime(i.last_verified_at, session.organization.timezone)}
                          {i.last_error && <span className="text-destructive"> · {i.last_error}</span>}
                        </p>
                      </div>
                      <StatusBadge value={i.connection_status} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
