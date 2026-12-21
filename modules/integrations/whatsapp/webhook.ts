import { hmacSha256Hex, safeEqual } from "@/lib/encryption/signing";

/** Meta signs webhook bodies with the app secret: `X-Hub-Signature-256: sha256=<hex>`. */
export function verifyMetaSignature(rawBody: string, header: string | null, appSecret: string) {
  if (!header?.startsWith("sha256=")) return false;
  return safeEqual(header.slice(7), hmacSha256Hex(appSecret, rawBody));
}

type WebhookPayload = {
  entry?: {
    changes?: {
      field?: string;
      value?: {
        statuses?: { id?: string; status?: string; recipient_id?: string; errors?: { code?: number; title?: string; message?: string }[] }[];
        messages?: { from?: string; type?: string; text?: { body?: string }; button?: { text?: string } }[];
      };
    }[];
  }[];
};

export type WebhookEvents = {
  failures: { messageId: string; error: string }[];
  optOuts: string[]; // sender numbers, digits only
};

const STOP_WORDS = new Set(["stop", "unsubscribe", "stop all", "cancel"]);

/** Pulls the two things we act on out of a WhatsApp Cloud API webhook: failed deliveries and opt-out replies. */
export function parseWhatsAppWebhook(payload: unknown): WebhookEvents {
  const events: WebhookEvents = { failures: [], optOuts: [] };
  for (const entry of (payload as WebhookPayload)?.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field && change.field !== "messages") continue;
      for (const s of change.value?.statuses ?? []) {
        if (s.status === "failed" && s.id) {
          const e = s.errors?.[0];
          events.failures.push({ messageId: s.id, error: `WhatsApp ${e?.code ?? ""} ${e?.title ?? e?.message ?? "delivery failed"}`.trim() });
        }
      }
      for (const m of change.value?.messages ?? []) {
        const text = (m.text?.body ?? m.button?.text ?? "").trim().toLowerCase();
        if (m.from && STOP_WORDS.has(text)) events.optOuts.push(m.from.replace(/\D/g, ""));
      }
    }
  }
  return events;
}
