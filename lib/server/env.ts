import "server-only";

/**
 * Server-only configuration. Optional integrations read their settings lazily,
 * so the app runs without them and the feature reports "not configured".
 */
export function env(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim() !== "" ? value.trim() : undefined;
}

export function requireEnv(name: string): string {
  const value = env(name);
  if (!value) throw new ConfigError(`${name} is not set`);
  return value;
}

export class ConfigError extends Error {
  readonly name = "ConfigError";
}

export const siteUrl = () => (env("NEXT_PUBLIC_SITE_URL") ?? "http://localhost:3000").replace(/\/$/, "");

export const integrationConfig = {
  googleAds: () => ({
    clientId: requireEnv("GOOGLE_OAUTH_CLIENT_ID"),
    clientSecret: requireEnv("GOOGLE_OAUTH_CLIENT_SECRET"),
    developerToken: requireEnv("GOOGLE_ADS_DEVELOPER_TOKEN"),
    apiVersion: env("GOOGLE_ADS_API_VERSION") ?? "v26",
  }),
  metaAds: () => ({
    appId: requireEnv("META_APP_ID"),
    appSecret: requireEnv("META_APP_SECRET"),
    apiVersion: env("META_GRAPH_API_VERSION") ?? "v27.0",
    conversionActionTypes: (env("META_CONVERSION_ACTION_TYPES") ?? "purchase,lead,complete_registration")
      .split(",").map((s) => s.trim()).filter(Boolean),
  }),
  isGoogleAdsConfigured: () =>
    !!(env("GOOGLE_OAUTH_CLIENT_ID") && env("GOOGLE_OAUTH_CLIENT_SECRET") && env("GOOGLE_ADS_DEVELOPER_TOKEN")),
  isMetaAdsConfigured: () => !!(env("META_APP_ID") && env("META_APP_SECRET")),
};
