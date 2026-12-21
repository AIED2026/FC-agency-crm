export type MetricRow = {
  ad_account_id: string;
  impressions: number;
  clicks: number;
  spend: number;
  conversions: number;
  conversion_value: number;
};

export type MetricTotals = {
  impressions: number;
  clicks: number;
  spend: number;
  conversions: number;
  conversionValue: number;
  ctr: number | null;
  cpc: number | null;
  cpa: number | null;
  roas: number | null;
};

/** Sums account-level daily rows and derives the standard ratios (null when undefined). */
export function summarizeMetrics(rows: MetricRow[]): MetricTotals {
  const t = rows.reduce(
    (acc, r) => ({
      impressions: acc.impressions + Number(r.impressions),
      clicks: acc.clicks + Number(r.clicks),
      spend: acc.spend + Number(r.spend),
      conversions: acc.conversions + Number(r.conversions),
      conversionValue: acc.conversionValue + Number(r.conversion_value),
    }),
    { impressions: 0, clicks: 0, spend: 0, conversions: 0, conversionValue: 0 },
  );
  return {
    ...t,
    ctr: t.impressions ? t.clicks / t.impressions : null,
    cpc: t.clicks ? t.spend / t.clicks : null,
    cpa: t.conversions ? t.spend / t.conversions : null,
    roas: t.spend ? t.conversionValue / t.spend : null,
  };
}
