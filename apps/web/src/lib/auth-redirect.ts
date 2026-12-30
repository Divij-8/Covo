import { safeNextPath } from "./api-client.ts";
import { normalizeAppOrigin } from "./app-origin.ts";

/** Build the Supabase email-confirmation callback URL, keeping a safe `next`. */
export function buildAuthCallbackUrl(origin: string, next?: string | null): string {
  const baseOrigin = normalizeAppOrigin(origin) ?? origin;
  const callback = new URL("/auth/callback", baseOrigin);
  const safeNext = safeNextPath(next);
  if (safeNext) {
    callback.searchParams.set("next", safeNext);
  }
  return callback.toString();
}
