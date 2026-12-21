import "server-only";
import { env, siteUrl } from "@/lib/server/env";
import type { AdProvider } from "./types";

export const OAUTH_NONCE_COOKIE = "crm_oauth_nonce";
export const OAUTH_STATE_MAX_AGE = 600; // seconds

/** URL slug <-> provider. Slugs keep underscores out of URLs. */
const SLUGS: Record<string, AdProvider> = { "google-ads": "google_ads", "meta-ads": "meta_ads" };
export const providerFromSlug = (slug: string): AdProvider | null => SLUGS[slug] ?? null;
export const slugForProvider = (p: AdProvider) => (p === "google_ads" ? "google-ads" : "meta-ads");
export const PROVIDER_LABELS: Record<AdProvider, string> = { google_ads: "Google Ads", meta_ads: "Meta Ads" };

export const callbackUrl = (provider: AdProvider) => `${siteUrl()}/api/integrations/${slugForProvider(provider)}/callback`;

/** Falls back to the service key so a missing optional secret doesn't break OAuth, but a dedicated one is recommended. */
export function stateSecret() {
  const s = env("OAUTH_STATE_SECRET") ?? env("SUPABASE_SECRET_KEY");
  if (!s) throw new Error("OAUTH_STATE_SECRET is not set");
  return s;
}

export type OAuthState = { org: string; uid: string; provider: AdProvider; nonce: string };
