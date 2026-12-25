import type { EmailOtpType } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";
import { safeRedirect } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

const TYPES: readonly string[] = ["email", "recovery"] satisfies EmailOtpType[];

/** Where the links in confirmation and password emails lead. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type");

  if (tokenHash && type && TYPES.includes(type)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({
      type: type as EmailOtpType,
      token_hash: tokenHash,
    });
    if (!error) {
      return NextResponse.redirect(new URL(safeRedirect(params.get("next")), request.nextUrl));
    }
  }
  return NextResponse.redirect(new URL("/login?link=expired", request.nextUrl));
}
