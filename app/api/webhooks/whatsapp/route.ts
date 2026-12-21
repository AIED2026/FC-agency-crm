import type { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/server/env";
import { safeEqual } from "@/lib/encryption/signing";
import { parseWhatsAppWebhook, verifyMetaSignature } from "@/modules/integrations/whatsapp/webhook";

/** Webhook verification handshake (Meta app dashboard -> WhatsApp -> Configuration). */
export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const expected = env("WHATSAPP_WEBHOOK_VERIFY_TOKEN");
  if (expected && p.get("hub.mode") === "subscribe" && safeEqual(p.get("hub.verify_token") ?? "", expected)) {
    return new Response(p.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("forbidden", { status: 403 });
}

/**
 * Delivery status updates and inbound replies. A failed status marks the
 * delivery failed; replying STOP withdraws the employee's WhatsApp consent.
 */
export async function POST(request: Request) {
  const appSecret = env("META_APP_SECRET");
  const raw = await request.text();
  if (!appSecret || !verifyMetaSignature(raw, request.headers.get("x-hub-signature-256"), appSecret)) {
    return new Response("invalid signature", { status: 401 });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new Response("bad request", { status: 400 });
  }
  const { failures, optOuts } = parseWhatsAppWebhook(payload);
  const admin = createAdminClient();

  for (const f of failures) {
    await admin
      .from("notification_deliveries")
      .update({ status: "failed", last_error: f.error.slice(0, 1000) })
      .eq("channel", "whatsapp")
      .eq("provider_message_id", f.messageId);
  }
  for (const number of optOuts) {
    await admin.from("profiles").update({ whatsapp_opt_in_at: null }).eq("phone_e164", `+${number}`);
  }
  // Always 200 quickly, or Meta retries the batch.
  return Response.json({ ok: true });
}
