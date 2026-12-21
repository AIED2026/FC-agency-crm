"use client";
import { useActionState } from "react";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { initialActionState } from "@/lib/validation/forms";
import { savePreferences } from "@/modules/notifications/actions";
import { CHANNEL_LABELS, NOTIFICATION_TYPES, type NotificationChannel } from "@/modules/notifications/catalog";

const CHANNELS: NotificationChannel[] = ["in_app", "email", "whatsapp"];

export function PreferencesForm({ saved, whatsappReady }: { saved: Record<string, Record<NotificationChannel, boolean>>; whatsappReady: boolean }) {
  const [state, formAction] = useActionState(savePreferences, initialActionState);
  return (
    <form action={formAction} className="grid gap-4">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="py-2 pr-4 font-medium">Notification</th>
              {CHANNELS.map((c) => <th key={c} className="w-24 py-2 text-center font-medium">{CHANNEL_LABELS[c]}</th>)}
            </tr>
          </thead>
          <tbody>
            {NOTIFICATION_TYPES.map((t) => (
              <tr key={t.type} className="border-b last:border-0">
                <td className="py-2.5 pr-4">
                  <p className="font-medium">{t.label}</p>
                  <p className="text-xs text-muted-foreground">{t.description}</p>
                </td>
                {CHANNELS.map((c) => (
                  <td key={c} className="text-center">
                    <input
                      type="checkbox"
                      name={`${t.type}:${c}`}
                      defaultChecked={saved[t.type]?.[c] ?? t.defaults[c]}
                      aria-label={`${t.label}: ${CHANNEL_LABELS[c]}`}
                      className="size-4"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!whatsappReady && (
        <p className="text-xs text-muted-foreground">
          WhatsApp messages are only sent once you add a mobile number and opt in on your profile.
        </p>
      )}
      <div className="flex items-center gap-3">
        <SubmitButton>Save preferences</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
