import "server-only";
import { integrationConfig } from "@/lib/server/env";
import {
  ProviderError,
  ReauthorizationRequired,
  type AdProviderAdapter,
  type MetricInput,
  type StoredSecret,
} from "../types";
import { collectAccounts, GAQL, mapMetricRows, mapObjects, type GaRow } from "./mappers";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
export const GOOGLE_ADS_SCOPE = "https://www.googleapis.com/auth/adwords";

export function googleAuthUrl(redirectUri: string, state: string) {
  const { clientId } = integrationConfig.googleAds();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GOOGLE_ADS_SCOPE,
    access_type: "offline", // we need a refresh token for background syncs
    prompt: "consent", // re-issue the refresh token on reconnect
    include_granted_scopes: "true",
    state,
  });
  return `${AUTH_URL}?${params}`;
}

type TokenResponse = { access_token: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string; error_description?: string };

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const { clientId, clientSecret } = integrationConfig.googleAds();
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...body }),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as TokenResponse;
  if (!res.ok) {
    if (json.error === "invalid_grant") throw new ReauthorizationRequired("Google revoked or expired the grant");
    throw new ProviderError(`Google token request failed: ${json.error_description ?? json.error ?? res.status}`, res.status, res.status >= 500);
  }
  return json;
}

export async function exchangeGoogleCode(code: string, redirectUri: string) {
  const t = await tokenRequest({ code, redirect_uri: redirectUri, grant_type: "authorization_code" });
  if (!t.refresh_token) {
    throw new ProviderError("Google did not return a refresh token. Remove the app's access in your Google account and connect again.");
  }
  return { refreshToken: t.refresh_token, accessToken: t.access_token, scopes: (t.scope ?? GOOGLE_ADS_SCOPE).split(" ") };
}

async function googleAdsFetch<T>(token: string, path: string, init: { method?: string; body?: unknown; loginCustomerId?: string | null } = {}): Promise<T> {
  const { developerToken, apiVersion } = integrationConfig.googleAds();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    "developer-token": developerToken,
    "Content-Type": "application/json",
  };
  if (init.loginCustomerId) headers["login-customer-id"] = init.loginCustomerId;
  const res = await fetch(`https://googleads.googleapis.com/${apiVersion}/${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; status?: string } };
  if (!res.ok) {
    if (res.status === 401) throw new ReauthorizationRequired("Google Ads rejected the access token");
    const message = json.error?.message ?? `HTTP ${res.status}`;
    throw new ProviderError(`Google Ads API: ${message}`, res.status, res.status === 429 || res.status >= 500);
  }
  return json;
}

async function search(token: string, customerId: string, query: string, loginCustomerId?: string | null): Promise<GaRow[]> {
  const rows: GaRow[] = [];
  let pageToken: string | undefined;
  do {
    const page = await googleAdsFetch<{ results?: GaRow[]; nextPageToken?: string }>(
      token,
      `customers/${customerId}/googleAds:search`,
      { method: "POST", body: { query, ...(pageToken ? { pageToken } : {}) }, loginCustomerId },
    );
    rows.push(...(page.results ?? []));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return rows;
}

const ids = (account: { metadata: Record<string, unknown>; externalAccountId: string }) => ({
  customerId: String(account.metadata.customer_id ?? account.externalAccountId.replace(/\D/g, "")),
  login: (account.metadata.login_customer_id as string | null | undefined) ?? null,
});

export const googleAdsAdapter: AdProviderAdapter = {
  provider: "google_ads",

  async accessToken(secret: StoredSecret) {
    if (!secret.refresh_token) throw new ReauthorizationRequired("No Google refresh token is stored");
    return (await tokenRequest({ refresh_token: secret.refresh_token, grant_type: "refresh_token" })).access_token;
  },

  async discoverAccounts(token) {
    const { resourceNames = [] } = await googleAdsFetch<{ resourceNames?: string[] }>(token, "customers:listAccessibleCustomers");
    const entries = [];
    for (const rn of resourceNames) {
      const accessibleId = rn.replace("customers/", "");
      try {
        const customer = await search(token, accessibleId, GAQL.customer, accessibleId);
        const clients = customer[0]?.customer?.manager ? await search(token, accessibleId, GAQL.clients, accessibleId) : [];
        entries.push({ accessibleId, customer, clients });
      } catch (e) {
        // Cancelled or suspended customers refuse queries; skip them rather than fail the sync.
        if (e instanceof ReauthorizationRequired) throw e;
      }
    }
    return collectAccounts(entries);
  },

  async fetchObjects(token, account) {
    const { customerId, login } = ids(account);
    const [campaigns, adGroups, ads] = await Promise.all([
      search(token, customerId, GAQL.campaigns, login),
      search(token, customerId, GAQL.adGroups, login),
      search(token, customerId, GAQL.ads, login),
    ]);
    return mapObjects(campaigns, adGroups, ads);
  },

  async fetchMetrics(token, account, range) {
    const { customerId, login } = ids(account);
    const levels = [
      ["customer", "account"],
      ["campaign", "campaign"],
      ["ad_group", "ad_group"],
    ] as const;
    const out: MetricInput[] = [];
    for (const [resource, level] of levels) {
      const rows = await search(token, customerId, GAQL.metrics(resource, range.since, range.until), login);
      out.push(...mapMetricRows(rows, level, account.currency));
    }
    return out;
  },
};
