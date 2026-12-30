import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { resolveRequestOrigin } from "@/lib/app-origin";
import { DEMO_COOKIE_NAME, isDemoAuthEnabled } from "@/lib/demo-auth";
import { getSupabaseConfig } from "@/lib/supabase/config";

const PROTECTED_PREFIXES = [
  "/",
  "/places",
  "/outings",
  "/profile",
  "/groups",
  "/onboarding",
];
const AUTH_PATHS = ["/sign-in", "/sign-up"];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) =>
      pathname === prefix ||
      (prefix !== "/" && pathname.startsWith(`${prefix}/`)),
  );
}

function isAuthPath(pathname: string): boolean {
  return AUTH_PATHS.includes(pathname);
}

function safeNext(value: string | null): string | null {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  ) {
    return null;
  }
  return value;
}

function redirectTo(path: string, request: NextRequest): NextResponse {
  return NextResponse.redirect(new URL(path, resolveRequestOrigin(request)));
}

function signInPath(pathname: string, search: string): string {
  const target = pathname + search;
  return target === "/"
    ? "/sign-in?next=%2F"
    : `/sign-in?next=${encodeURIComponent(target)}`;
}

/**
 * Refresh the Supabase session on every page request and protect signed-in
 * routes. When Supabase is not configured but demo mode is on, a demo cookie
 * stands in for a session. Invitation links (/invite/...) stay public.
 */
export async function proxy(request: NextRequest) {
  const config = getSupabaseConfig();
  const { pathname, search } = request.nextUrl;

  // The callback route owns its cookies and redirects.
  if (pathname === "/auth/callback" || pathname === "/auth/recovery") {
    return NextResponse.next({ request });
  }

  // Supabase falls back to the site root when a callback URL is not allowlisted.
  if (
    pathname === "/" &&
    (request.nextUrl.searchParams.has("code") ||
      request.nextUrl.searchParams.has("error_code"))
  ) {
    return redirectTo("/auth/callback" + search, request);
  }
  if (!config) {
    const demoSubject = isDemoAuthEnabled()
      ? request.cookies.get(DEMO_COOKIE_NAME)?.value
      : undefined;
    const hasDemoSession = Boolean(demoSubject);

    if (!hasDemoSession && isProtectedPath(pathname)) {
      return redirectTo(signInPath(pathname, search), request);
    }
    if (hasDemoSession && isAuthPath(pathname)) {
      return redirectTo(
        safeNext(request.nextUrl.searchParams.get("next")) ?? "/",
        request,
      );
    }
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(config.url, config.anonKey, {
    cookieOptions: { secure: process.env.NEXT_PUBLIC_APP_ORIGIN?.startsWith("https://") },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && isProtectedPath(pathname)) {
    return redirectTo(signInPath(pathname, search), request);
  }

  if (user && isAuthPath(pathname)) {
    return redirectTo(
      safeNext(request.nextUrl.searchParams.get("next")) ?? "/",
      request,
    );
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|robots.txt|sw.js|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
