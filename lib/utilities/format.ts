/**
 * Timestamps are stored in UTC (§3) and displayed in the agency's timezone.
 * DATE columns (deadlines, due dates) have no timezone and are shown as-is.
 */
export function formatDateTime(iso: string | null | undefined, timeZone: string) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone }).format(new Date(iso));
}

export function formatDate(date: string | null | undefined) {
  if (!date) return "—";
  // Parse YYYY-MM-DD as a calendar date, not a UTC instant.
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Today's calendar date (YYYY-MM-DD) in the given timezone. */
export function todayIn(timeZone: string, now: Date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function isOverdue(dueDate: string | null | undefined, status: string, today: string) {
  return !!dueDate && dueDate < today && status !== "completed" && status !== "cancelled";
}

export function formatMinutes(total: number) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}

export function formatMoney(amount: number, currency: string) {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(amount);
}

export const humanize = (value: string) => value.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

/** Add (or subtract) whole calendar days to a YYYY-MM-DD date. DST-safe. */
export function addDays(date: string, days: number) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
