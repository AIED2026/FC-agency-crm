import Link from "next/link";
import { PERIODS, type PeriodKey } from "@/modules/reports/period";
import { cn } from "@/lib/utils";

/** Preset links plus a GET form for a custom range. Other query params (e.g. metric) are preserved. */
export function PeriodPicker({
  basePath, active, from, to, keep = {},
}: { basePath: string; active: PeriodKey; from: string; to: string; keep?: Record<string, string | undefined> }) {
  const href = (period: string) => {
    const q = new URLSearchParams({ ...Object.fromEntries(Object.entries(keep).filter(([, v]) => v) as [string, string][]), period });
    return `${basePath}?${q}`;
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex rounded-md border p-0.5 text-sm">
        {(Object.keys(PERIODS) as PeriodKey[]).filter((k) => k !== "custom").map((k) => (
          <Link key={k} href={href(k)} className={cn("rounded px-2.5 py-1 text-muted-foreground hover:text-foreground", active === k && "bg-accent font-medium text-foreground")}>
            {PERIODS[k]}
          </Link>
        ))}
      </div>
      <form method="get" action={basePath} className="flex items-center gap-1.5 text-sm">
        {Object.entries(keep).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}
        <input type="hidden" name="period" value="custom" />
        <input type="date" name="from" defaultValue={from} aria-label="From" className={cn("h-8 rounded-md border bg-background px-2 text-xs", active === "custom" && "border-primary")} />
        <span className="text-muted-foreground">–</span>
        <input type="date" name="to" defaultValue={to} aria-label="To" className={cn("h-8 rounded-md border bg-background px-2 text-xs", active === "custom" && "border-primary")} />
        <button className="h-8 rounded-md border px-2.5 text-xs hover:bg-accent">Apply</button>
      </form>
    </div>
  );
}
