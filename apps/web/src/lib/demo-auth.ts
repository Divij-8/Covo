/**
 * Local demo sign-in for testing without Supabase.
 *
 * Demo mode is off by default. It turns on only when:
 * - Supabase is not configured (no public URL and anon key), and
 * - NEXT_PUBLIC_DEMO_AUTH=true, and
 * - the API runs with AUTH_DEV_MODE=true in development/test.
 *
 * As soon as Supabase settings exist, demo mode turns off automatically.
 */

export const DEMO_COOKIE_NAME = "covo_demo_subject";
const DEMO_STORAGE_KEY = "covo_demo_identity";

export function isDemoAuthEnabled(): boolean {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (supabaseUrl && anonKey) {
    return false;
  }
  const flag = process.env.NEXT_PUBLIC_DEMO_AUTH?.trim().toLowerCase();
  return flag === "true" || flag === "1";
}

/** Demo identities are short, simple email-like labels. */
export function normalizeDemoSubject(value: string): string | null {
  const cleaned = value.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._+@-]{1,79}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export function readDemoSubject(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const stored = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (stored && normalizeDemoSubject(stored)) {
      return normalizeDemoSubject(stored);
    }
  } catch {
    // Storage can be blocked. Fall back to the cookie below.
  }
  if (typeof document !== "undefined") {
    for (const part of document.cookie.split(";")) {
      const [rawName, ...rest] = part.trim().split("=");
      if (rawName === DEMO_COOKIE_NAME) {
        try {
          const decoded = decodeURIComponent(rest.join("="));
          return normalizeDemoSubject(decoded);
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

export function rememberDemoSubject(subject: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DEMO_STORAGE_KEY, subject);
  } catch {
    // Storage can be blocked. The cookie below is enough for the proxy.
  }
  if (typeof document !== "undefined") {
    document.cookie = `${DEMO_COOKIE_NAME}=${encodeURIComponent(subject)}; path=/; max-age=2592000; samesite=lax`;
  }
}

export function forgetDemoSubject(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(DEMO_STORAGE_KEY);
  } catch {
    // Ignore blocked storage.
  }
  if (typeof document !== "undefined") {
    document.cookie = `${DEMO_COOKIE_NAME}=; path=/; max-age=0; samesite=lax`;
  }
}
