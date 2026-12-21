import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { isOrgAdmin } from "@/lib/permissions";
import { randomToken, signPayload } from "@/lib/encryption/signing";
import { googleAuthUrl } from "@/modules/integrations/google-ads/client";
import { metaAuthUrl } from "@/modules/integrations/meta-ads/client";
import { isProviderConfigured } from "@/modules/integrations/sync";
import {
  OAUTH_NONCE_COOKIE, OAUTH_STATE_MAX_AGE, callbackUrl, providerFromSlug, stateSecret, type OAuthState,
} from "@/modules/integrations/oauth";

/** Starts the read-only OAuth flow. Org owners/admins only. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/integrations/[provider]/connect">) {
  const { provider: slug } = await ctx.params;
  const provider = providerFromSlug(slug);
  const back = new URL("/settings/integrations", request.nextUrl.origin);
  if (!provider) return NextResponse.json({ error: "unknown provider" }, { status: 404 });

  const session = await getSession();
  if (!isOrgAdmin(session.role)) {
    back.searchParams.set("error", "Only owners and admins can connect integrations.");
    return NextResponse.redirect(back);
  }
  if (!isProviderConfigured(provider)) {
    back.searchParams.set("error", "This integration is not configured on the server yet.");
    return NextResponse.redirect(back);
  }

  const nonce = randomToken();
  const state = signPayload({ org: session.organization.id, uid: session.userId, provider, nonce } satisfies OAuthState, stateSecret());
  const redirectUri = callbackUrl(provider);
  const url = provider === "google_ads" ? googleAuthUrl(redirectUri, state) : metaAuthUrl(redirectUri, state);

  const response = NextResponse.redirect(url);
  response.cookies.set(OAUTH_NONCE_COOKIE, nonce, {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax", // sent on the provider's top-level redirect back to us
    path: "/api/integrations",
    maxAge: OAUTH_STATE_MAX_AGE,
  });
  return response;
}
