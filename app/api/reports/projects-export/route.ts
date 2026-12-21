import type { NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { csvResponse, toCsv } from "@/lib/utilities/csv";
import { resolvePeriod } from "@/modules/reports/period";

/** Project summary CSV. Rows and ad figures are whatever RLS lets the caller see. */
export async function GET(request: NextRequest) {
  const session = await getSession();
  const { from, to } = resolvePeriod(Object.fromEntries(request.nextUrl.searchParams), session.organization.timezone);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("report_project_summary", { p_from: from, p_to: to });
  if (error) return Response.json({ error: "Could not build the report." }, { status: 500 });

  const rows = (data ?? []).map((r) => [
    r.project_name, r.client_name, r.status, r.priority, r.deadline, r.manager_name,
    r.tasks_total, r.tasks_open, r.tasks_overdue, r.tasks_blocked, r.tasks_completed_in_period,
    (r.minutes_logged_in_period / 60).toFixed(2),
    r.ads_visible ? r.ad_spend : "", r.ads_visible ? r.ad_clicks : "", r.ads_visible ? r.ad_conversions : "",
    r.ads_visible ? r.ad_conversion_value : "",
  ]);
  const csv = toCsv(
    ["Project", "Client", "Status", "Priority", "Deadline", "Manager", "Tasks", "Open", "Overdue", "Blocked",
      "Completed in period", "Hours logged", "Ad spend", "Ad clicks", "Conversions", "Conversion value"],
    rows,
  );
  return csvResponse(`projects_${from}_${to}.csv`, csv);
}
