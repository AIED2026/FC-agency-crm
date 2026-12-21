import type { NextRequest } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { csvResponse, toCsv } from "@/lib/utilities/csv";
import { resolvePeriod } from "@/modules/reports/period";

/** Daily or campaign ads CSV for one project. Requires ads export permission on that project. */
export async function GET(request: NextRequest) {
  const session = await getSession();
  const params = request.nextUrl.searchParams;
  const projectId = z.guid().safeParse(params.get("project"));
  if (!projectId.success) return Response.json({ error: "project is required" }, { status: 400 });
  const { from, to } = resolvePeriod(Object.fromEntries(params), session.organization.timezone);

  const supabase = await createClient();
  const { data: allowed } = await supabase.rpc("can_export_project_ads", { p_project_id: projectId.data });
  if (!allowed) return Response.json({ error: "You don't have permission to export this project's ads data." }, { status: 403 });

  const { data: project } = await supabase.from("projects").select("project_name").eq("id", projectId.data).single();
  const name = project?.project_name ?? "project";

  if (params.get("view") === "campaigns") {
    const { data, error } = await supabase.rpc("report_ads_campaigns", { p_project_id: projectId.data, p_from: from, p_to: to });
    if (error) return Response.json({ error: "Could not build the export." }, { status: 500 });
    const { data: accounts } = await supabase.from("ad_accounts").select("id, account_name, provider, currency");
    const byId = new Map((accounts ?? []).map((a) => [a.id, a]));
    const csv = toCsv(
      ["Platform", "Ad account", "Currency", "Campaign", "Status", "Spend", "Impressions", "Clicks", "Conversions", "Conversion value"],
      (data ?? []).map((r) => {
        const a = byId.get(r.ad_account_id);
        return [a?.provider, a?.account_name, a?.currency, r.campaign_name, r.campaign_status, r.spend, r.impressions, r.clicks, r.conversions, r.conversion_value];
      }),
    );
    return csvResponse(`${name}_campaigns_${from}_${to}.csv`, csv);
  }

  const { data, error } = await supabase.rpc("report_ads_daily", { p_project_id: projectId.data, p_from: from, p_to: to });
  if (error) return Response.json({ error: "Could not build the export." }, { status: 500 });
  const csv = toCsv(
    ["Date", "Spend", "Impressions", "Clicks", "Conversions", "Conversion value"],
    (data ?? []).map((r) => [r.metric_date, r.spend, r.impressions, r.clicks, r.conversions, r.conversion_value]),
  );
  return csvResponse(`${name}_daily_${from}_${to}.csv`, csv);
}
