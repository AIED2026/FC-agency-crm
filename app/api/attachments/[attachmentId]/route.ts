import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

/**
 * Opens a private file through a 60-second signed URL. Both the attachment row
 * and the storage object are read with the user's client, so RLS decides.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/attachments/[attachmentId]">) {
  await getSession();
  const { attachmentId } = await ctx.params;
  if (!z.guid().safeParse(attachmentId).success) return new Response("not found", { status: 404 });

  const supabase = await createClient();
  const { data: file } = await supabase
    .from("attachments")
    .select("storage_path, file_name")
    .eq("id", attachmentId)
    .maybeSingle();
  if (!file) return new Response("not found", { status: 404 });

  const download = request.nextUrl.searchParams.get("download") === "1";
  const { data, error } = await supabase.storage
    .from("project-files")
    .createSignedUrl(file.storage_path, 60, download ? { download: file.file_name } : undefined);
  if (error || !data) return new Response("not found", { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
