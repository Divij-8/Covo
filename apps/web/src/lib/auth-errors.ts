import type { AuthError } from "@supabase/supabase-js";

export interface AuthCallbackErrorInfo {
  error?: string | null;
  errorCode?: string | null;
  errorDescription?: string | null;
}

/** Parse Supabase error details that arrive in the URL fragment. */
export function parseAuthCallbackHash(hash: string): AuthCallbackErrorInfo {
  const params = new URLSearchParams(
    hash.startsWith("#") ? hash.slice(1) : hash,
  );
  const description = params.get("error_description")?.trim();
  return {
    error: params.get("error")?.trim() || null,
    errorCode: params.get("error_code")?.trim() || null,
    errorDescription: description ? description.slice(0, 300) : null,
  };
}

/** Turn callback error details into a short message for the sign-in page. */
export function getAuthCallbackMessage(
  info: AuthCallbackErrorInfo,
): string | null {
  const { error, errorCode, errorDescription } = info;
  if (!error && !errorCode && !errorDescription) {
    return null;
  }
  if (error === "supabase_not_configured") {
    return "Supabase is not configured yet, so this link could not be opened.";
  }
  const code = (errorCode ?? "").toLowerCase();
  const description = (errorDescription ?? "").toLowerCase();
  if (code === "otp_expired" || description.includes("expired")) {
    return "This email link has expired or was already used. Sign in with your password or use Forgot password to request a new reset link.";
  }
  if (
    code === "access_denied" ||
    code === "invalid_grant" ||
    description.includes("invalid") ||
    error === "auth_callback_failed"
  ) {
    return "This link didn’t work. For a password reset, request a fresh link and open it in the same browser.";
  }
  return "This email link didn’t work. Sign in or use Forgot password.";
}

/** Turn Supabase auth errors into short, friendly messages. */
export function friendlyAuthMessage(
  error: AuthError | null | undefined,
): string {
  if (!error) {
    return "Something went wrong. Please try again.";
  }
  const code = error.code ?? "";
  const message = error.message.toLowerCase();

  if (
    code === "invalid_credentials" ||
    message.includes("invalid login credentials")
  ) {
    return "That email and password do not match. Use Forgot password to get a reset link, or create an account if you’re new.";
  }
  if (
    code === "email_not_confirmed" ||
    message.includes("email not confirmed")
  ) {
    return "Confirm your email first. Check your inbox for the confirmation link.";
  }
  if (
    code === "user_already_exists" ||
    message.includes("already registered")
  ) {
    return "An account with this email already exists. Sign in instead.";
  }
  if (
    code === "weak_password" ||
    message.includes("password should be at least")
  ) {
    return "Use a password with at least 6 characters.";
  }
  if (
    code === "email_address_not_authorized" ||
    message.includes("email address not authorized")
  ) {
    return "The email provider restricts delivery to this address. Ask the Covo administrator to configure SMTP.";
  }
  if (
    code === "over_email_send_rate_limit" ||
    message.includes("email rate limit")
  ) {
    return "The email service has reached its sending limit. Wait before requesting another email.";
  }
  if (message.includes("error sending") || message.includes("smtp")) {
    return "The email provider could not send the link. Please contact the Covo administrator.";
  }
  if (message.includes("rate limit") || message.includes("too many")) {
    return "Too many attempts. Wait a minute and try again.";
  }
  if (code === "signup_disabled" || message.includes("signups not allowed")) {
    return "New sign-ups are turned off for this project.";
  }
  if (
    code === "validation_failed" ||
    message.includes("unable to validate email")
  ) {
    return "Enter a valid email address.";
  }
  if (message.includes("failed to fetch") || message.includes("network")) {
    return "Covo could not reach the sign-in service. Check your connection and try again.";
  }
  return error.message || "Something went wrong. Please try again.";
}
