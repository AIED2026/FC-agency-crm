import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { isOrgAdmin, ORG_ROLE_LABELS } from "@/lib/permissions";
import { isWhatsAppConfigured } from "@/modules/notifications/channels/whatsapp";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProfileForm } from "@/components/settings/profile-form";
import { OrganizationForm } from "@/components/settings/organization-form";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const session = await getSession();
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, job_title, phone_e164, whatsapp_opt_in_at")
    .eq("id", session.userId)
    .single();
  const org = session.organization;

  return (
    <div className="grid max-w-3xl gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Your profile</CardTitle>
          <p className="text-sm text-muted-foreground">{session.email} · {ORG_ROLE_LABELS[session.role]}</p>
        </CardHeader>
        <CardContent>
          <ProfileForm
            fullName={profile?.full_name ?? ""}
            jobTitle={profile?.job_title ?? null}
            phone={profile?.phone_e164 ?? null}
            whatsappOptIn={!!profile?.whatsapp_opt_in_at}
            whatsappAvailable={isWhatsAppConfigured()}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Organization</CardTitle></CardHeader>
        <CardContent>
          {isOrgAdmin(session.role) ? (
            <OrganizationForm name={org.name} timezone={org.timezone} currency={org.currency} />
          ) : (
            <dl className="grid gap-2 text-sm sm:grid-cols-3">
              <div><dt className="text-muted-foreground">Name</dt><dd>{org.name}</dd></div>
              <div><dt className="text-muted-foreground">Timezone</dt><dd>{org.timezone}</dd></div>
              <div><dt className="text-muted-foreground">Currency</dt><dd>{org.currency}</dd></div>
            </dl>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
