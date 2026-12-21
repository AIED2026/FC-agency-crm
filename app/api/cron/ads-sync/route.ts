import { isAuthorizedCronRequest, unauthorized } from "@/lib/server/cron";
import { syncDueIntegrations } from "@/modules/integrations/sync";

export const maxDuration = 300;

/** Called every 6 hours by Supabase Cron (pg_net). Read-only pull from Google Ads and Meta. */
export async function POST(request: Request) {
  if (!isAuthorizedCronRequest(request)) return unauthorized();
  const results = await syncDueIntegrations({ budgetMs: 270_000 });
  return Response.json({ integrations: results.length, results });
}

export const GET = POST;
