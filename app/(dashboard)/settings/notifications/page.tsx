import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PreferencesForm } from "@/components/settings/preferences-form";
import type { NotificationChannel } from "@/modules/notifications/catalog";

export const metadata = { title: "Notification settings" };

export default async function NotificationSettingsPage() {
  const session = await getSession();
  const supabase = await createClient();
  const [{ data: prefs }, { data: profile }] = await Promise.all([
    supabase.from("notification_preferences").select("type, in_app, email, whatsapp").eq("user_id", session.userId),
    supabase.from("profiles").select("whatsapp_opt_in_at, phone_e164").eq("id", session.userId).single(),
  ]);
  const saved: Record<string, Record<NotificationChannel, boolean>> = {};
  for (const p of prefs ?? []) saved[p.type] = { in_app: p.in_app, email: p.email, whatsapp: p.whatsapp };

  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>What you get notified about</CardTitle>
        <p className="text-sm text-muted-foreground">
          Turning off &ldquo;In app&rdquo; still records the notification, already marked read. You never get notified about your own actions.
        </p>
      </CardHeader>
      <CardContent>
        <PreferencesForm saved={saved} whatsappReady={!!(profile?.whatsapp_opt_in_at && profile.phone_e164)} />
      </CardContent>
    </Card>
  );
}
