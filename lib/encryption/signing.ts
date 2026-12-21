import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** Constant-time string comparison (no early exit on the first differing byte). */
export function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function hmacSha256Hex(secret: string, data: string) {
  return createHmac("sha256", secret).update(data).digest("hex");
}

export const randomToken = (bytes = 24) => randomBytes(bytes).toString("base64url");

/**
 * Compact signed token: base64url(JSON payload) + "." + base64url(HMAC).
 * Used for OAuth `state` so the callback can trust who started the flow.
 */
export function signPayload(payload: Record<string, unknown>, secret: string) {
  const body = Buffer.from(JSON.stringify({ ...payload, iat: Math.floor(Date.now() / 1000) })).toString("base64url");
  const sig = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyPayload<T extends Record<string, unknown>>(token: string, secret: string, maxAgeSeconds: number): T | null {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = createHmac("sha256", secret).update(body).digest("base64url");
  if (!safeEqual(sig, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T & { iat?: number };
    if (typeof payload.iat !== "number" || Date.now() / 1000 - payload.iat > maxAgeSeconds) return null;
    return payload;
  } catch {
    return null;
  }
}
