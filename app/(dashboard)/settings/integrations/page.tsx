import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { hasAgencyAccess, isOrgAdmin } from "@/lib/permissions";
import { isProviderConfigured } from "@/modules/integrations/sync";
import { PROVIDER_LABELS, slugForProvider } from "@/modules/integrations/oauth";
import { disconnectIntegration, syncIntegrationNow } from "@/modules/settings/actions";
import { isEmailConfigured } from "@/modules/notifications/channels/email";
import { isWhatsAppConfigured } from "@/modules/notifications/channels/whatsapp";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { EmptyState } from "@/components/dashboard/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime, humanize } from "@/lib/utilities/format";
import type { AdProvider } from "@/modules/integrations/types";

export const metadata = { title: "Integrations" };

const PROVIDERS: AdProvider[] = ["google_ads", "meta_ads"];

export default async function IntegrationsPage({ searchParams }: PageProps<"/settings/integrations">) {
  const session = await getSession();
  if (!hasAgencyAccess(session.role)) {
    return <EmptyState title="Integrations are managed by agency administrators" />;
  }
  const { connected, error } = await searchParams;
  const admin = isOrgAdmin(session.role);
  const tz = session.organization.timezone;
  const supabase = await createClient();

  const [{ data: integrations }, { data: runs }, { data: accounts }] = await Promise.all([
    supabase
      .from("integrations")
      // secret_ref is deliberately not selectable by users; list columns explicitly.
      .select("id, provider, display_name, connection_status, last_verified_at, last_error, expires_at, scopes")
      .in("provider", PROVIDERS),
    supabase
      .from("ad_sync_runs")
      .select("id, integration_id, trigger, status, accounts_synced, rows_upserted, error, started_at, finished_at")
      .order("started_at", { ascending: false })
      .limit(15),
    supabase.from("ad_accounts").select("id, integration_id"),
  ]);

  return (
    <div className="grid max-w-4xl gap-6">
      {typeof connected === "string" && (
        <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300">
          {PROVIDER_LABELS[connected as AdProvider] ?? "Integration"} connected. The first sync is running; ad accounts appear below in a minute or two.
        </p>
      )}
      {typeof error === "string" && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300">{error}</p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {PROVIDERS.map((provider) => {
          const integration = (integrations ?? []).find((i) => i.provider === provider);
          const configured = isProviderConfigured(provider);
          const accountCount = integration ? (accounts ?? []).filter((a) => a.integration_id === integration.id).length : 0;
          const live = integration && integration.connection_status !== "disconnected";
          return (
            <Card key={provider}>
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle>{PROVIDER_LABELS[provider]}</CardTitle>
                    <p className="mt-1 text-xs text-muted-foreground">Read-only reporting access. Nothing is ever changed in your ad accounts.</p>
                  </div>
                  {integration ? <StatusBadge value={integration.connection_status} /> : <Badge>Not connected</Badge>}
                </div>
              </CardHeader>
              <CardContent className="grid gap-3 text-sm">
                {integration && (
                  <dl className="grid grid-cols-2 gap-2">
                    <div><dt className="text-xs text-muted-foreground">Ad accounts found</dt><dd className="font-medium tabular-nums">{accountCount}</dd></div>
                    <div><dt className="text-xs text-muted-foreground">Last verified</dt><dd>{formatDateTime(integration.last_verified_at, tz)}</dd></div>
                    {integration.expires_at && (
                      <div className="col-span-2"><dt className="text-xs text-muted-foreground">Access expires</dt><dd>{formatDateTime(integration.expires_at, tz)}</dd></div>
                    )}
                    {integration.last_error && <p className="col-span-2 text-xs text-destructive">{integration.last_error}</p>}
                  </dl>
                )}
                {!configured && (
                  <p className="text-xs text-muted-foreground">
                    Not configured on the server. Set the {provider === "google_ads" ? "GOOGLE_OAUTH_* and GOOGLE_ADS_DEVELOPER_TOKEN" : "META_APP_ID and META_APP_SECRET"} environment variables.
                  </p>
                )}
                {admin && configured && (
                  <div className="flex flex-wrap gap-2">
                    <a href={`/api/integrations/${slugForProvider(provider)}/connect`} className={buttonVariants({ size: "sm", variant: live ? "outline" : "default" })}>
                      {live ? "Reconnect" : "Connect"}
                    </a>
                    {live && integration.connection_status === "connected" && (
                      <form action={syncIntegrationNow.bind(null, integration.id)}>
                        <Button size="sm" variant="outline">Sync now</Button>
                      </form>
                    )}
                    {live && (
                      <form action={disconnectIntegration.bind(null, integration.id)}>
                        <Button size="sm" variant="ghost" className="text-muted-foreground hover:text-destructive">Disconnect</Button>
                      </form>
                    )}
                  </div>
                )}
                {!admin && <p className="text-xs text-muted-foreground">Only owners and admins can connect or disconnect.</p>}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent syncs</CardTitle>
          <p className="text-sm text-muted-foreground">Accounts sync every 6 hours. New accounts must still be mapped to projects by agency staff.</p>
        </CardHeader>
        <CardContent>
          {(runs ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No syncs yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Started</TableHead><TableHead>Platform</TableHead><TableHead>Trigger</TableHead>
                  <TableHead>Status</TableHead><TableHead className="text-right">Accounts</TableHead><TableHead className="text-right">Rows</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs!.map((r) => {
                  const provider = (integrations ?? []).find((i) => i.id === r.integration_id)?.provider;
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="whitespace-nowrap">{formatDateTime(r.started_at, tz)}</TableCell>
                      <TableCell>{provider ? PROVIDER_LABELS[provider as AdProvider] : "—"}</TableCell>
                      <TableCell>{humanize(r.trigger)}</TableCell>
                      <TableCell>
                        <StatusBadge value={r.status} />
                        {r.error && <p className="mt-1 max-w-xs truncate text-xs text-muted-foreground" title={r.error}>{r.error}</p>}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{r.accounts_synced}</TableCell>
                      <TableCell className="text-right tabular-nums">{r.rows_upserted.toLocaleString()}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Notification channels</CardTitle></CardHeader>
        <CardContent className="grid gap-2 text-sm">
          <ChannelRow label="Email (Resend)" ready={isEmailConfigured()} hint="RESEND_API_KEY and EMAIL_FROM" />
          <ChannelRow label="WhatsApp Cloud API" ready={isWhatsAppConfigured()} hint="WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_TEMPLATE_NAME" />
        </CardContent>
      </Card>
    </div>
  );
}

function ChannelRow({ label, ready, hint }: { label: string; ready: boolean; hint: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="font-medium">{label}</p>
        {!ready && <p className="text-xs text-muted-foreground">Set {hint} to enable.</p>}
      </div>
      <Badge tone={ready ? "green" : "neutral"}>{ready ? "Ready" : "Not configured"}</Badge>
    </div>
  );
}
