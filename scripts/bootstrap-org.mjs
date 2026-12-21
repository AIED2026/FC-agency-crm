// Creates the first agency workspace and its owner account.
//
//   npm run bootstrap -- --email owner@agency.com --name "Acme Agency" --slug acme \
//     [--full-name "Jane Doe"] [--timezone Asia/Kolkata] [--currency INR]
//
// Sends the owner an invitation email (or reuses an existing account).
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local.
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    name: { type: "string" },
    slug: { type: "string" },
    "full-name": { type: "string", default: "" },
    timezone: { type: "string", default: "UTC" },
    currency: { type: "string", default: "USD" },
  },
});
if (!values.email || !values.name || !values.slug) {
  console.error("Usage: npm run bootstrap -- --email <owner email> --name <agency name> --slug <url-slug> [--timezone] [--currency]");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local");
  process.exit(1);
}
const admin = createClient(url, key, { auth: { persistSession: false } });

let { data: profile } = await admin.from("profiles").select("id").ilike("email", values.email).maybeSingle();
if (!profile) {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const { data, error } = await admin.auth.admin.inviteUserByEmail(values.email, {
    data: { full_name: values["full-name"] },
    redirectTo: `${site}/auth/callback`,
  });
  if (error) throw error;
  profile = { id: data.user.id };
  console.log(`Invitation sent to ${values.email}`);
}

const { data: orgId, error } = await admin.rpc("bootstrap_organization", {
  p_owner_user_id: profile.id,
  p_name: values.name,
  p_slug: values.slug,
  p_timezone: values.timezone,
  p_currency: values.currency,
});
if (error) throw error;
console.log(`Created organization ${values.name} (${orgId}) with ${values.email} as owner.`);
