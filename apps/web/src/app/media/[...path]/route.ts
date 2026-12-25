import { ATTACHMENTS_BUCKET } from "@lifeline/database";
import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const LINK_SECONDS = 3600;

/**
 * Sends the browser to a short-lived link for a private file. Storage policies
 * decide whether this person may have one, so guessing a path gives nothing.
 */
export async function GET(_: NextRequest, { params }: RouteContext<"/media/[...path]">) {
  const path = (await params).path.join("/");
  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from(ATTACHMENTS_BUCKET)
    .createSignedUrl(path, LINK_SECONDS);
  if (error) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(data.signedUrl, {
    status: 302,
    // Reused for less time than the link itself lasts.
    headers: { "Cache-Control": `private, max-age=${LINK_SECONDS - 600}` },
  });
}
