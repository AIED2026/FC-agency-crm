import "server-only";
import { env } from "@/lib/server/env";
import type { SendResult } from "./email";

export const isWhatsAppConfigured = () =>
  !!(env("WHATSAPP_ACCESS_TOKEN") && env("WHATSAPP_PHONE_NUMBER_ID") && env("WHATSAPP_TEMPLATE_NAME"));

// Cloud API error codes that will not succeed on retry (invalid/unsupported recipient, opted out, template issues).
const PERMANENT_ERRORS = new Set([131026, 131047, 131050, 131051, 132000, 132001, 132005, 132007, 132012, 132015, 132016, 133010, 100]);

/**
 * Business-initiated WhatsApp messages must use a pre-approved template.
 * Expected template body: "{{1}}  Open: {{2}}" (see README).
 */
export async function sendWhatsAppTemplate(input: { to: string; params: string[] }): Promise<SendResult> {
  const version = env("META_GRAPH_API_VERSION") ?? "v27.0";
  const res = await fetch(`https://graph.facebook.com/${version}/${env("WHATSAPP_PHONE_NUMBER_ID")}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env("WHATSAPP_ACCESS_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: input.to,
      type: "template",
      template: {
        name: env("WHATSAPP_TEMPLATE_NAME"),
        language: { code: env("WHATSAPP_TEMPLATE_LANGUAGE") ?? "en" },
        components: [{ type: "body", parameters: input.params.map((text) => ({ type: "text", text })) }],
      },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    messages?: { id: string }[];
    error?: { message?: string; code?: number };
  };
  if (res.ok && data.messages?.[0]?.id) return { ok: true, providerId: data.messages[0].id };
  const code = data.error?.code;
  return {
    ok: false,
    error: `WhatsApp ${res.status}${code ? ` (${code})` : ""}: ${data.error?.message ?? "error"}`,
    retry: !(code && PERMANENT_ERRORS.has(code)) && (res.status === 429 || res.status >= 500 || res.status === 401),
  };
}
