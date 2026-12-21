import "server-only";
import { env } from "./env";
import { safeEqual } from "@/lib/encryption/signing";

/**
 * Scheduled endpoints are called by Supabase Cron (pg_net) with
 * `Authorization: Bearer <CRON_SECRET>`. Anything else gets 401.
 */
export function isAuthorizedCronRequest(request: Request) {
  const secret = env("CRON_SECRET");
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  return safeEqual(header, `Bearer ${secret}`);
}

export const unauthorized = () => Response.json({ error: "unauthorized" }, { status: 401 });
