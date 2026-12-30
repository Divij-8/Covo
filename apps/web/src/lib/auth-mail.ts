import type { SupabaseClient } from "@supabase/supabase-js";
import { buildAuthCallbackUrl } from "./auth-redirect.ts";
import { friendlyAuthMessage } from "./auth-errors.ts";

export type MailKind = "reset" | "confirmation";

export async function requestAuthMail(
  auth: Pick<SupabaseClient["auth"], "resend" | "resetPasswordForEmail">,
  kind: MailKind,
  address: string,
  origin: string,
  next?: string | null,
): Promise<string | null> {
  const email = address.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return "Enter a valid email address.";
  const redirectTo =
    kind === "reset"
      ? new URL("/auth/recovery", origin).href
      : buildAuthCallbackUrl(origin, next);
  try {
    const { error } =
      kind === "reset"
        ? await auth.resetPasswordForEmail(email, { redirectTo })
        : await auth.resend({
            type: "signup",
            email,
            options: { emailRedirectTo: redirectTo },
          });
    return error ? friendlyAuthMessage(error) : null;
  } catch {
    return "Unable to reach the email service. Check your connection and try again.";
  }
}

// Rebuild the destination from trusted settings. Never navigate to pasted URLs.
export function recoveryDestination(
  input: string,
  project: string,
  origin: string,
) {
  try {
    const source = new URL(input.trim());
    const target = new URL("/auth/v1/verify", project);
    const token = source.searchParams.get("token");
    if (
      source.origin !== target.origin ||
      source.pathname !== target.pathname ||
      source.searchParams.get("type") !== "recovery" ||
      !token ||
      !/^pkce_[a-zA-Z0-9_-]{32,256}$/.test(token)
    )
      return null;
    target.search = new URLSearchParams({
      token,
      type: "recovery",
      redirect_to: new URL("/auth/recovery", origin).href,
    }).toString();
    return target.href;
  } catch {
    return null;
  }
}
