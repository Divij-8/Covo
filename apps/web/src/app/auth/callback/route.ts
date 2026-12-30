import { NextResponse } from "next/server";

import { processAuthCallback, resolveCallbackRedirectUrl } from "@/lib/auth-callback";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Finish Supabase email confirmation / magic link sign-in. Supabase redirects
 * here with either `code` (PKCE) or `token_hash` + `type`. The redirect uses
 * the canonical public app origin, never the container bind address.
 */
export async function GET(request: Request) {
  const supabase = await createSupabaseServerClient();
  const outcome = await processAuthCallback(request, { supabase });
  return NextResponse.redirect(resolveCallbackRedirectUrl(outcome, request));
}
