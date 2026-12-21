import { num, type AdObjectInput, type DiscoveredAccount, type MetricInput, type MetricLevel } from "../types";

export type MetaAccount = {
  id?: string; // "act_123"
  account_id?: string; // "123"
  name?: string;
  currency?: string;
  timezone_name?: string;
  account_status?: number;
  business?: { id?: string; name?: string };
};

export type MetaObject = {
  id: string;
  name?: string;
  effective_status?: string;
  status?: string;
  objective?: string;
  campaign_id?: string;
  adset_id?: string;
};

export type MetaAction = { action_type?: string; value?: string };

export type MetaInsight = {
  date_start?: string;
  campaign_id?: string;
  adset_id?: string;
  impressions?: string;
  reach?: string;
  clicks?: string;
  spend?: string;
  actions?: MetaAction[];
  action_values?: MetaAction[];
};

/** https://developers.facebook.com/docs/marketing-api/reference/ad-account (account_status) */
const ACCOUNT_STATUS: Record<number, string> = {
  1: "ACTIVE",
  2: "DISABLED",
  3: "UNSETTLED",
  7: "PENDING_RISK_REVIEW",
  8: "PENDING_SETTLEMENT",
  9: "IN_GRACE_PERIOD",
  100: "PENDING_CLOSURE",
  101: "CLOSED",
  201: "ANY_ACTIVE",
  202: "ANY_CLOSED",
};

export const metaAccountStatus = (code?: number) => (code == null ? null : (ACCOUNT_STATUS[code] ?? String(code)));

export function mapAccounts(accounts: MetaAccount[]): DiscoveredAccount[] {
  const seen = new Set<string>();
  const out: DiscoveredAccount[] = [];
  for (const a of accounts) {
    const id = a.account_id ?? a.id?.replace(/^act_/, "");
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({
      externalAccountId: id,
      name: a.name ?? null,
      currency: a.currency ?? null,
      timezone: a.timezone_name ?? null,
      status: metaAccountStatus(a.account_status),
      metadata: { act_id: `act_${id}`, business_id: a.business?.id ?? null, business_name: a.business?.name ?? null },
    });
  }
  return out;
}

export function mapMetaObjects(campaigns: MetaObject[], adSets: MetaObject[], ads: MetaObject[]): AdObjectInput[] {
  const status = (o: MetaObject) => o.effective_status ?? o.status ?? null;
  return [
    ...campaigns.map((c) => ({
      type: "campaign" as const, external_id: c.id, name: c.name ?? null, status: status(c),
      objective: c.objective ?? null, parent_type: null, parent_external_id: null,
    })),
    ...adSets.map((s) => ({
      type: "ad_set" as const, external_id: s.id, name: s.name ?? null, status: status(s),
      objective: null, parent_type: "campaign" as const, parent_external_id: s.campaign_id ?? null,
    })),
    ...ads.map((a) => ({
      type: "ad" as const, external_id: a.id, name: a.name ?? null, status: status(a),
      objective: null, parent_type: "ad_set" as const, parent_external_id: a.adset_id ?? null,
    })),
  ];
}

/**
 * Sums the configured conversion action types. Meta reports several aliases
 * for one event (e.g. "purchase" and "offsite_conversion.fb_pixel_purchase"),
 * so only the exact configured types are counted, never prefixes.
 */
export function sumActions(actions: MetaAction[] | undefined, types: string[]) {
  if (!actions?.length) return 0;
  const wanted = new Set(types);
  return actions.reduce((total, a) => (a.action_type && wanted.has(a.action_type) ? total + num(a.value) : total), 0);
}

export function mapInsights(rows: MetaInsight[], level: MetricLevel, currency: string | null, conversionTypes: string[]): MetricInput[] {
  return rows
    .filter((r) => r.date_start)
    .map((r) => ({
      date: r.date_start!,
      level,
      external_id: level === "campaign" ? (r.campaign_id ?? null) : level === "ad_set" ? (r.adset_id ?? null) : null,
      impressions: num(r.impressions),
      reach: r.reach == null ? null : num(r.reach),
      clicks: num(r.clicks),
      spend: num(r.spend),
      conversions: sumActions(r.actions, conversionTypes),
      conversion_value: sumActions(r.action_values, conversionTypes),
      currency,
      raw: { actions: r.actions ?? [], action_values: r.action_values ?? [] },
    }));
}
