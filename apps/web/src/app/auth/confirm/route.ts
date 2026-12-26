import { type EmailOtpType, isAuthPKCECodeVerifierMissingError } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";
import { safeRedirect } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

const TYPES: readonly string[] = ["email", "recovery"] satisfies EmailOtpType[];

/**
 * Where the links in confirmation and password emails lead. The emails in
 * supabase/templates carry a token. Supabase's standard ones, the only ones on
 * its free plan, go through Supabase first and arrive here with a code.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safeRedirect(params.get("next"));
  const goTo = (path: string) => NextResponse.redirect(new URL(path, request.nextUrl));
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return goTo(next);
    // Only the browser that asked for the email can sign in with its link. The
    // address is confirmed all the same.
    if (isAuthPKCECodeVerifierMissingError(error)) {
      return goTo(
        next === "/reset-password" ? "/login?link=other-browser" : "/login?link=confirmed",
      );
    }
  }

  if (tokenHash && type && TYPES.includes(type)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({
      type: type as EmailOtpType,
      token_hash: tokenHash,
    });
    if (!error) return goTo(next);
  }
  return goTo("/login?link=expired");
}
