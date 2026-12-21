/** Provider-neutral shapes passed to the ingest_* database functions. */

export type AdProvider = "google_ads" | "meta_ads";
export type ObjectType = "campaign" | "ad_group" | "ad_set" | "ad";
export type MetricLevel = "account" | "campaign" | "ad_group" | "ad_set";

export type DiscoveredAccount = {
  externalAccountId: string;
  name: string | null;
  currency: string | null;
  timezone: string | null;
  status: string | null;
  metadata: Record<string, unknown>;
};

export type AdObjectInput = {
  type: ObjectType;
  external_id: string;
  name: string | null;
  status: string | null;
  objective: string | null;
  parent_type: ObjectType | null;
  parent_external_id: string | null;
  metadata?: Record<string, unknown>;
};

export type MetricInput = {
  date: string;
  level: MetricLevel;
  external_id: string | null;
  impressions: number;
  reach: number | null;
  clicks: number;
  spend: number;
  conversions: number;
  conversion_value: number;
  currency: string | null;
  raw: Record<string, unknown>;
};

export type DateRange = { since: string; until: string };

export type StoredSecret = { refresh_token?: string; access_token?: string };

type AccountRef = { externalAccountId: string; currency: string | null; metadata: Record<string, unknown> };

export interface AdProviderAdapter {
  provider: AdProvider;
  /** Turns the stored secret into a usable access token (refreshing if needed). */
  accessToken(secret: StoredSecret): Promise<string>;
  discoverAccounts(token: string): Promise<DiscoveredAccount[]>;
  fetchObjects(token: string, account: AccountRef): Promise<AdObjectInput[]>;
  fetchMetrics(token: string, account: AccountRef, range: DateRange): Promise<MetricInput[]>;
}

/** The grant was revoked or expired: a person has to reconnect the integration. */
export class ReauthorizationRequired extends Error {
  readonly name = "ReauthorizationRequired";
}

export class ProviderError extends Error {
  readonly name = "ProviderError";
  constructor(message: string, readonly status?: number, readonly retryable = false) {
    super(message);
  }
}

/** Numbers from provider JSON may be strings (int64) or missing. */
export const num = (v: unknown) => {
  const n = typeof v === "number" ? v : Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
