import "server-only";
import { env } from "@/lib/server/env";

export type SendResult =
  | { ok: true; providerId: string | null }
  | { ok: false; error: string; retry: boolean };

export const isEmailConfigured = () => !!(env("RESEND_API_KEY") && env("EMAIL_FROM"));

/** Send one email through Resend's REST API. */
export async function sendEmail(input: { to: string; subject: string; html: string; text: string; idempotencyKey: string }): Promise<SendResult> {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env("RESEND_API_KEY")}`,
      "Content-Type": "application/json",
      "Idempotency-Key": input.idempotencyKey,
    },
    body: JSON.stringify({ from: env("EMAIL_FROM"), to: [input.to], subject: input.subject, html: input.html, text: input.text }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
  if (res.ok) return { ok: true, providerId: data.id ?? null };
  // 429 and 5xx are temporary; other 4xx (bad address, unverified domain) won't fix themselves.
  return { ok: false, error: `Resend ${res.status}: ${data.message ?? data.name ?? "error"}`, retry: res.status === 429 || res.status >= 500 };
}
