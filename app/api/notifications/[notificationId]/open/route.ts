import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

/** Marks a notification read and follows its link (also the target of email/WhatsApp links' in-app twin). */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/notifications/[notificationId]/open">) {
  const session = await getSession();
  const { notificationId } = await ctx.params;
  const fallback = new URL("/notifications", request.nextUrl.origin);
  if (!z.guid().safeParse(notificationId).success) return NextResponse.redirect(fallback);

  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("link, read_at")
    .eq("id", notificationId)
    .eq("user_id", session.userId)
    .maybeSingle();
  if (data && !data.read_at) {
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", notificationId);
  }
  // Links are stored as app-relative paths (checked in the database); never redirect off-site.
  const link = data?.link && data.link.startsWith("/") && !data.link.startsWith("//") ? data.link : "/notifications";
  return NextResponse.redirect(new URL(link, request.nextUrl.origin));
}
