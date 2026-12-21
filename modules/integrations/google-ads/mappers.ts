import { num, type AdObjectInput, type DiscoveredAccount, type MetricInput, type MetricLevel } from "../types";

/** Google Ads REST rows (camelCase JSON; int64 values arrive as strings). */
export type GaRow = {
  customer?: { id?: string; descriptiveName?: string; currencyCode?: string; timeZone?: string; manager?: boolean; status?: string };
  customerClient?: { id?: string; descriptiveName?: string; currencyCode?: string; timeZone?: string; manager?: boolean; status?: string; level?: string };
  campaign?: { id?: string; name?: string; status?: string; advertisingChannelType?: string };
  adGroup?: { id?: string; name?: string; status?: string };
  adGroupAd?: { status?: string; ad?: { id?: string; name?: string; type?: string } };
  segments?: { date?: string };
  metrics?: { impressions?: string; clicks?: string; costMicros?: string; conversions?: number; conversionsValue?: number };
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const GAQL = {
  customer:
    "SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.time_zone, customer.manager, customer.status FROM customer",
  clients:
    "SELECT customer_client.id, customer_client.descriptive_name, customer_client.currency_code, customer_client.time_zone, " +
    "customer_client.manager, customer_client.status, customer_client.level FROM customer_client WHERE customer_client.level <= 1",
  campaigns:
    "SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type FROM campaign WHERE campaign.status != 'REMOVED'",
  adGroups: "SELECT ad_group.id, ad_group.name, ad_group.status, campaign.id FROM ad_group WHERE ad_group.status != 'REMOVED'",
  ads:
    "SELECT ad_group_ad.ad.id, ad_group_ad.ad.name, ad_group_ad.ad.type, ad_group_ad.status, ad_group.id " +
    "FROM ad_group_ad WHERE ad_group_ad.status != 'REMOVED'",
  metrics(level: "customer" | "campaign" | "ad_group", since: string, until: string) {
    if (!DATE.test(since) || !DATE.test(until)) throw new Error("invalid date range");
    const id = level === "campaign" ? "campaign.id, " : level === "ad_group" ? "ad_group.id, " : "";
    return (
      `SELECT ${id}segments.date, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions, ` +
      `metrics.conversions_value FROM ${level} WHERE segments.date BETWEEN '${since}' AND '${until}'`
    );
  },
};

/** "1234567890" -> "123-456-7890" (how people recognise Google Ads accounts). */
export const formatCustomerId = (id: string) => id.replace(/\D/g, "").replace(/^(\d{3})(\d{3})(\d{4})$/, "$1-$2-$3");

/**
 * From each accessible customer's own row plus (for managers) its client rows,
 * produce the de-duplicated list of non-manager accounts to report on.
 * login_customer_id records which manager account must be named in API calls.
 */
export function collectAccounts(entries: { accessibleId: string; customer: GaRow[]; clients: GaRow[] }[]): DiscoveredAccount[] {
  const out = new Map<string, DiscoveredAccount>();
  // Direct access first, so an account reachable both ways is called without a manager header.
  for (const { customer } of entries) {
    const self = customer[0]?.customer;
    if (self?.id && !self.manager) {
      out.set(self.id, {
        externalAccountId: formatCustomerId(self.id),
        name: self.descriptiveName ?? null,
        currency: self.currencyCode ?? null,
        timezone: self.timeZone ?? null,
        status: self.status ?? null,
        metadata: { customer_id: self.id, login_customer_id: null },
      });
    }
  }
  for (const { accessibleId, customer, clients } of entries) {
    if (!customer[0]?.customer?.manager) continue;
    for (const row of clients) {
      const c = row.customerClient;
      if (!c?.id || c.manager || out.has(c.id)) continue;
      out.set(c.id, {
        externalAccountId: formatCustomerId(c.id),
        name: c.descriptiveName ?? null,
        currency: c.currencyCode ?? null,
        timezone: c.timeZone ?? null,
        status: c.status ?? null,
        metadata: { customer_id: c.id, login_customer_id: accessibleId },
      });
    }
  }
  return [...out.values()];
}

export function mapObjects(campaigns: GaRow[], adGroups: GaRow[], ads: GaRow[]): AdObjectInput[] {
  const objects: AdObjectInput[] = [];
  for (const r of campaigns) {
    if (!r.campaign?.id) continue;
    objects.push({
      type: "campaign", external_id: r.campaign.id, name: r.campaign.name ?? null, status: r.campaign.status ?? null,
      objective: r.campaign.advertisingChannelType ?? null, parent_type: null, parent_external_id: null,
    });
  }
  for (const r of adGroups) {
    if (!r.adGroup?.id) continue;
    objects.push({
      type: "ad_group", external_id: r.adGroup.id, name: r.adGroup.name ?? null, status: r.adGroup.status ?? null,
      objective: null, parent_type: "campaign", parent_external_id: r.campaign?.id ?? null,
    });
  }
  for (const r of ads) {
    const ad = r.adGroupAd?.ad;
    if (!ad?.id) continue;
    objects.push({
      type: "ad", external_id: ad.id, name: ad.name ?? ad.type ?? null, status: r.adGroupAd?.status ?? null,
      objective: null, parent_type: "ad_group", parent_external_id: r.adGroup?.id ?? null,
    });
  }
  return objects;
}

export function mapMetricRows(rows: GaRow[], level: MetricLevel, currency: string | null): MetricInput[] {
  return rows
    .filter((r) => r.segments?.date)
    .map((r) => ({
      date: r.segments!.date!,
      level,
      external_id: level === "campaign" ? (r.campaign?.id ?? null) : level === "ad_group" ? (r.adGroup?.id ?? null) : null,
      impressions: num(r.metrics?.impressions),
      reach: null, // Google Ads reports no additive daily reach at these levels
      clicks: num(r.metrics?.clicks),
      spend: num(r.metrics?.costMicros) / 1_000_000,
      conversions: num(r.metrics?.conversions),
      conversion_value: num(r.metrics?.conversionsValue),
      currency,
      raw: { ...r.metrics },
    }));
}
