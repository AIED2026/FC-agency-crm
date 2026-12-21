"use client";
import { useEffect, useMemo, useRef, useState } from "react";

export type DailyPoint = { date: string; value: number };
/** Serializable number format (functions can't cross the server/client boundary). */
export type ValueFormat = { currency?: string; decimals?: number };

function formatter({ currency, decimals = 0 }: ValueFormat) {
  const nf = new Intl.NumberFormat(undefined, currency
    ? { style: "currency", currency, maximumFractionDigits: Math.max(decimals, 1), notation: "compact" }
    : { maximumFractionDigits: Math.max(decimals, 1), notation: "compact" });
  const full = new Intl.NumberFormat(undefined, currency
    ? { style: "currency", currency, maximumFractionDigits: 2 }
    : { maximumFractionDigits: 2 });
  return { axis: (n: number) => nf.format(n), full: (n: number) => full.format(n) };
}

const HEIGHT = 220;
const PAD = { top: 12, right: 12, bottom: 26, left: 56 };

function niceMax(max: number) {
  if (max <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(max));
  const f = max / exp;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * exp;
}

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });

/**
 * Single-series daily line + 10% area wash, one y-axis from zero, crosshair
 * tooltip on hover/focus, and a table view for screen readers and exact values.
 */
export function DailyChart({ data, label, valueFormat = {} }: { data: DailyPoint[]; label: string; valueFormat?: ValueFormat }) {
  const { axis, full: format } = useMemo(() => formatter(valueFormat), [valueFormat]);
  const wrapRef = useRef<HTMLDivElement>(null);
  // null until measured in the browser: the chart renders client-only, so locale
  // formatting can't differ between server and client (hydration mismatch).
  const [width, setWidth] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geom = useMemo(() => {
    const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
    const innerW = (width ?? 640) - PAD.left - PAD.right;
    const innerH = HEIGHT - PAD.top - PAD.bottom;
    const x = (i: number) => PAD.left + (data.length <= 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
    const y = (v: number) => PAD.top + innerH - (v / max) * innerH;
    const line = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join("");
    const area = data.length ? `${line}L${x(data.length - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z` : "";
    // max is 1/2/5/10 x 10^n, so fifths are round numbers (1000, 400, 200, ...).
    const ticks = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => t * max);
    const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(innerW / 70))));
    return { x, y, line, area, ticks, labelEvery, innerW };
  }, [data, width]);

  const total = data.reduce((s, d) => s + d.value, 0);
  const point = hover != null ? data[hover] : null;

  const w = width ?? 640;

  function onMove(clientX: number) {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect || data.length === 0) return;
    const rel = (clientX - rect.left - PAD.left) / geom.innerW;
    setHover(Math.min(data.length - 1, Math.max(0, Math.round(rel * (data.length - 1)))));
  }

  return (
    <figure className="grid gap-2">
      <div
        ref={wrapRef}
        className="relative outline-none focus-visible:ring-2 focus-visible:ring-ring"
        tabIndex={0}
        role="img"
        aria-label={width === null ? `${label} per day` : `${label} per day, ${shortDate(data[0]?.date ?? "")} to ${shortDate(data.at(-1)?.date ?? "")}. Total ${format(total)}. Use arrow keys to read values.`}
        onPointerMove={(e) => onMove(e.clientX)}
        onPointerLeave={() => setHover(null)}
        onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") setHover((h) => Math.min(data.length - 1, (h ?? -1) + 1));
          if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? data.length) - 1));
        }}
      >
        {width === null ? (
          <div style={{ height: HEIGHT }} className="animate-pulse rounded-md bg-muted/50" />
        ) : (
        <svg width={w} height={HEIGHT} className="block overflow-visible">
          {geom.ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={w - PAD.right} y1={geom.y(t)} y2={geom.y(t)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={PAD.left - 8} y={geom.y(t)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[11px] tabular-nums">
                {axis(t)}
              </text>
            </g>
          ))}
          {data.map((d, i) =>
            i % geom.labelEvery === 0 ? (
              <text key={d.date} x={geom.x(i)} y={HEIGHT - 6} textAnchor="middle" className="fill-muted-foreground text-[11px]">
                {shortDate(d.date)}
              </text>
            ) : null,
          )}
          <path d={geom.area} fill="var(--viz-series-1)" fillOpacity={0.1} />
          <path d={geom.line} fill="none" stroke="var(--viz-series-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {point && hover != null && (
            <g pointerEvents="none">
              <line x1={geom.x(hover)} x2={geom.x(hover)} y1={PAD.top} y2={HEIGHT - PAD.bottom} stroke="var(--muted-foreground)" strokeWidth={1} />
              <circle cx={geom.x(hover)} cy={geom.y(point.value)} r={4.5} fill="var(--viz-series-1)" stroke="var(--card)" strokeWidth={2} />
            </g>
          )}
        </svg>
        )}
        {width !== null && point && hover != null && (
          <div
            className="pointer-events-none absolute top-0 z-10 rounded-md border bg-card px-2.5 py-1.5 text-xs shadow-sm"
            style={{ left: Math.min(Math.max(geom.x(hover) - 60, 0), w - 130), minWidth: 120 }}
          >
            <p className="text-muted-foreground">{shortDate(point.date)}</p>
            <p className="font-semibold tabular-nums">{format(point.value)}</p>
          </div>
        )}
      </div>
      {width !== null && (
      <details className="text-sm">
        <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Show as table</summary>
        <div className="mt-2 max-h-64 overflow-y-auto">
          <table className="w-full text-xs">
            <thead><tr className="border-b text-left text-muted-foreground"><th className="py-1 font-medium">Date</th><th className="py-1 text-right font-medium">{label}</th></tr></thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.date} className="border-b last:border-0"><td className="py-1">{shortDate(d.date)}</td><td className="py-1 text-right tabular-nums">{format(d.value)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      )}
    </figure>
  );
}
