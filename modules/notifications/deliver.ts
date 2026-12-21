import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/server/env";
import { renderEmail, toWhatsAppNumber, whatsappTemplateParams, type OutgoingNotification } from "./render";
import { isEmailConfigured, sendEmail, type SendResult } from "./channels/email";
import { isWhatsAppConfigured, sendWhatsAppTemplate } from "./channels/whatsapp";

export type DeliveryStats = { claimed: number; sent: number; failed: number; skipped: number };

/**
 * Drains the notification delivery queue until it is empty or the time budget
 * runs out. Safe to run concurrently: claims use FOR UPDATE SKIP LOCKED.
 */
export async function deliverPendingNotifications({ budgetMs = 50_000, batchSize = 50 } = {}): Promise<DeliveryStats> {
  const admin = createAdminClient();
  const stats: DeliveryStats = { claimed: 0, sent: 0, failed: 0, skipped: 0 };
  const deadline = Date.now() + budgetMs;
  const site = siteUrl();

  while (Date.now() < deadline) {
    const { data: batch, error } = await admin.rpc("claim_notification_deliveries", { p_limit: batchSize });
    if (error) throw new Error(`claim failed: ${error.message}`);
    if (!batch?.length) break;
    stats.claimed += batch.length;

    await Promise.all(
      batch.map(async (d) => {
        const n: OutgoingNotification = {
          type: d.notification_type,
          title: d.title,
          body: d.body,
          link: d.link,
          recipientName: d.recipient_name,
          organizationName: d.organization_name,
        };
        let result: SendResult | "skipped";
        try {
          if (d.channel === "email") {
            result = isEmailConfigured()
              ? await sendEmail({ to: d.recipient_email, ...renderEmail(n, site), idempotencyKey: `delivery-${d.delivery_id}-${d.attempts}` })
              : "skipped";
          } else {
            result = isWhatsAppConfigured() && d.recipient_phone
              ? await sendWhatsAppTemplate({ to: toWhatsAppNumber(d.recipient_phone), params: whatsappTemplateParams(n, site) })
              : "skipped";
          }
        } catch (e) {
          result = { ok: false, error: e instanceof Error ? e.message : String(e), retry: true };
        }

        if (result === "skipped") {
          stats.skipped++;
          await admin.rpc("complete_notification_delivery", { p_delivery_id: d.delivery_id, p_status: "skipped", p_error: `${d.channel} is not configured` });
        } else if (result.ok) {
          stats.sent++;
          await admin.rpc("complete_notification_delivery", {
            p_delivery_id: d.delivery_id, p_status: "sent", p_provider_message_id: result.providerId ?? undefined,
          });
        } else {
          stats.failed++;
          await admin.rpc("complete_notification_delivery", {
            p_delivery_id: d.delivery_id, p_status: "failed", p_error: result.error, p_retry: result.retry,
          });
        }
      }),
    );
  }
  return stats;
}
