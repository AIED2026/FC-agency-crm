import { addDays, todayIn } from "@/lib/utilities/format";

export const PERIODS = { "7d": "Last 7 days", "30d": "Last 30 days", "90d": "Last 90 days", mtd: "Month to date", custom: "Custom" } as const;
export type PeriodKey = keyof typeof PERIODS;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 366;

/** Resolves ?period=&from=&to= into an inclusive date range in the org's timezone. */
export function resolvePeriod(
  params: { period?: string | null; from?: string | null; to?: string | null },
  timeZone: string,
  now: Date = new Date(),
): { key: PeriodKey; from: string; to: string } {
  const today = todayIn(timeZone, now);
  const key = (params.period && params.period in PERIODS ? params.period : "30d") as PeriodKey;
  if (key === "custom" && params.from && params.to && DATE.test(params.from) && DATE.test(params.to)) {
    let [from, to] = params.from <= params.to ? [params.from, params.to] : [params.to, params.from];
    if (to > today) to = today;
    if (from > to) from = to;
    if (from < addDays(to, -MAX_DAYS)) from = addDays(to, -MAX_DAYS);
    return { key, from, to };
  }
  if (key === "mtd") return { key, from: `${today.slice(0, 8)}01`, to: today };
  const days = key === "7d" ? 7 : key === "90d" ? 90 : 30;
  return { key: key === "custom" ? "30d" : key, from: addDays(today, -(days - 1)), to: today };
}
