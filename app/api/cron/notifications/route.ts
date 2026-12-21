import { isAuthorizedCronRequest, unauthorized } from "@/lib/server/cron";
import { deliverPendingNotifications } from "@/modules/notifications/deliver";

export const maxDuration = 60;

/** Called every minute by Supabase Cron (pg_net). Drains the email/WhatsApp queue. */
export async function POST(request: Request) {
  if (!isAuthorizedCronRequest(request)) return unauthorized();
  const stats = await deliverPendingNotifications({ budgetMs: 50_000 });
  return Response.json(stats);
}

export const GET = POST;
