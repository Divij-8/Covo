import type { EmailOtpType } from "@supabase/supabase-js";

import { safeNextPath } from "./api-client.ts";
import { resolveRequestOrigin } from "./app-origin.ts";

export interface AuthCallbackFailure {
  code?: string | null;
  message?: string | null;
}

export interface AuthCallbackClient {
  auth: {
    exchangeCodeForSession(
      code: string,
    ): Promise<{ data?: object; error: AuthCallbackFailure | null }>;
    verifyOtp(params: {
      token_hash: string;
      type: EmailOtpType;
    }): Promise<{ error: AuthCallbackFailure | null }>;
  };
}

export interface AuthCallbackOutcome {
  path: string;
  status: "success" | "error";
  errorCode?: string;
  errorDescription?: string;
}

interface ErrorDetails {
  errorCode?: string;
  errorDescription?: string;
}

function cleanDetail(
  value: string | null | undefined,
  maxLength = 300,
): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) {
    return undefined;
  }
  return trimmed.slice(0, maxLength);
}

function buildErrorPath(next: string, details: ErrorDetails): string {
  if (next === "/reset-password") {
    return "/reset-password?error=recovery_failed";
  }
  const params = new URLSearchParams();
  params.set("error", "auth_callback_failed");
  if (details.errorCode) {
    params.set("error_code", details.errorCode);
  }
  if (details.errorDescription) {
    params.set("error_description", details.errorDescription);
  }
  if (next !== "/") {
    params.set("next", next);
  }
  return `/sign-in?${params.toString()}`;
}

/**
 * Process a Supabase email callback. Supabase sends either a
 * `code` (PKCE), `token_hash` + `type` (OTP), or error parameters. Error
 * details are kept in the redirect query so the sign-in page can show them.
 */
export async function processAuthCallback(
  request: Request,
  options: { supabase: AuthCallbackClient | null },
): Promise<AuthCallbackOutcome> {
  const url = new URL(request.url);
  const recovery =
    url.pathname === "/auth/recovery" ||
    url.searchParams.get("type") === "recovery";
  const next = recovery
    ? "/reset-password"
    : (safeNextPath(url.searchParams.get("next")) ?? "/");
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const queryError = cleanDetail(url.searchParams.get("error"));
  const details: ErrorDetails = {
    errorCode: cleanDetail(url.searchParams.get("error_code")) ?? queryError,
    errorDescription: cleanDetail(url.searchParams.get("error_description")),
  };

  if (queryError) {
    return {
      path: buildErrorPath(next, details),
      status: "error",
      ...details,
    };
  }

  if (!options.supabase) {
    return {
      path: `/sign-in?error=supabase_not_configured${
        next !== "/" ? `&next=${encodeURIComponent(next)}` : ""
      }`,
      status: "error",
    };
  }

  if (code) {
    const { data, error } =
      await options.supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return {
        path:
          data && "redirectType" in data && data.redirectType === "recovery"
            ? "/reset-password"
            : next,
        status: "success",
      };
    }
    details.errorCode = cleanDetail(error.code) ?? details.errorCode;
    details.errorDescription =
      cleanDetail(error.message) ?? details.errorDescription;
  }

  if (tokenHash && type && (!recovery || type === "recovery")) {
    const { error } = await options.supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: type as EmailOtpType,
    });
    if (!error) {
      return {
        path: type === "recovery" ? "/reset-password" : next,
        status: "success",
      };
    }
    details.errorCode = cleanDetail(error.code) ?? details.errorCode;
    details.errorDescription =
      cleanDetail(error.message) ?? details.errorDescription;
  }

  return {
    path: buildErrorPath(next, details),
    status: "error",
    ...details,
  };
}

/** Build the absolute redirect URL using the canonical public origin. */
export function resolveCallbackRedirectUrl(
  outcome: AuthCallbackOutcome,
  request: Request,
): URL {
  return new URL(outcome.path, resolveRequestOrigin(request));
}
