import { NextResponse, after, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { safeEqual, verifyPayload } from "@/lib/encryption/signing";
import { exchangeGoogleCode } from "@/modules/integrations/google-ads/client";
import { exchangeMetaCode } from "@/modules/integrations/meta-ads/client";
import { syncIntegration } from "@/modules/integrations/sync";
import {
  OAUTH_NONCE_COOKIE, OAUTH_STATE_MAX_AGE, PROVIDER_LABELS, callbackUrl, providerFromSlug, stateSecret, type OAuthState,
} from "@/modules/integrations/oauth";

export const maxDuration = 300;

/**
 * OAuth return leg. Verifies the signed state, the nonce cookie and that the
 * same org admin is still signed in, stores the credential in Vault (never in
 * a table), then starts a first sync after the response.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/integrations/[provider]/callback">) {
  const { provider: slug } = await ctx.params;
  const provider = providerFromSlug(slug);
  const params = request.nextUrl.searchParams;
  const back = new URL("/settings/integrations", request.nextUrl.origin);
  const fail = (message: string) => {
    back.searchParams.set("error", message);
    const res = NextResponse.redirect(back);
    res.cookies.delete({ name: OAUTH_NONCE_COOKIE, path: "/api/integrations" });
    return res;
  };
  if (!provider) return NextResponse.json({ error: "unknown provider" }, { status: 404 });
  if (params.get("error")) return fail("The connection was cancelled or refused.");

  const state = verifyPayload<OAuthState>(params.get("state") ?? "", stateSecret(), OAUTH_STATE_MAX_AGE);
  const nonce = request.cookies.get(OAUTH_NONCE_COOKIE)?.value ?? "";
  if (!state || state.provider !== provider || !nonce || !safeEqual(state.nonce, nonce)) {
    return fail("The connection link expired or was not started here. Try again.");
  }
  const session = await getSession();
  const membership = session.memberships.find((m) => m.organizationId === state.org);
  if (session.userId !== state.uid || !membership || !["owner", "admin"].includes(membership.role)) {
    return fail("Only the owner or admin who started the connection can finish it.");
  }
  const code = params.get("code");
  if (!code) return fail("The provider did not return an authorization code.");

  let secret: string;
  let scopes: string[];
  let expiresAt: string | null = null;
  try {
    if (provider === "google_ads") {
      const t = await exchangeGoogleCode(code, callbackUrl(provider));
      secret = JSON.stringify({ refresh_token: t.refreshToken });
      scopes = t.scopes;
    } else {
      const t = await exchangeMetaCode(code, callbackUrl(provider));
      secret = JSON.stringify({ access_token: t.accessToken });
      scopes = t.scopes;
      expiresAt = t.expiresAt;
    }
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Could not complete the connection.");
  }

  // One integration per provider per organization: reconnecting replaces the credential.
  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("integrations")
    .select("id")
    .eq("organization_id", state.org)
    .eq("provider", provider)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  const fields = {
    connection_status: "connected" as const,
    scopes,
    connected_by: session.userId,
    expires_at: expiresAt,
    last_verified_at: new Date().toISOString(),
    last_error: null,
  };
  const { data: integration, error } = existing
    ? await admin.from("integrations").update(fields).eq("id", existing.id).select("id").single()
    : await admin
        .from("integrations")
        .insert({ organization_id: state.org, provider, display_name: PROVIDER_LABELS[provider], ...fields })
        .select("id")
        .single();
  if (error || !integration) return fail("Could not save the integration.");

  const { error: secretError } = await admin.rpc("set_integration_secret", { p_integration_id: integration.id, p_secret: secret });
  if (secretError) {
    await admin.from("integrations").update({ connection_status: "error", last_error: "Could not store credentials" }).eq("id", integration.id);
    return fail("Could not store the credentials securely.");
  }

  after(() => syncIntegration(integration.id, { trigger: "connect", triggeredBy: session.userId }).then(() => undefined));

  back.searchParams.set("connected", provider);
  const res = NextResponse.redirect(back);
  res.cookies.delete({ name: OAUTH_NONCE_COOKIE, path: "/api/integrations" });
  return res;
}
