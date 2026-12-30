import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";

import type { EmailOtpType } from "@supabase/supabase-js";

import {
  getConfiguredAppOrigin,
  normalizeAppOrigin,
  resolveRequestOrigin,
} from "../app-origin.ts";
import {
  processAuthCallback,
  resolveCallbackRedirectUrl,
  type AuthCallbackClient,
  type AuthCallbackFailure,
} from "../auth-callback.ts";
import { buildAuthCallbackUrl } from "../auth-redirect.ts";
import { getAuthCallbackMessage, parseAuthCallbackHash } from "../auth-errors.ts";

const ENV_KEYS = ["APP_ORIGIN", "NEXT_PUBLIC_APP_ORIGIN"] as const;
const originalEnv = Object.fromEntries(
  ENV_KEYS.map((key) => [key, process.env[key]]),
) as Record<(typeof ENV_KEYS)[number], string | undefined>;

function restoreEnv() {
  for (const key of ENV_KEYS) {
    const value = originalEnv[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

beforeEach(() => {
  for (const key of ENV_KEYS) {
    delete process.env[key];
  }
});

afterEach(() => {
  restoreEnv();
});

interface FakeSupabase {
  client: AuthCallbackClient;
  calls: {
    exchanged: string[];
    verified: { token_hash: string; type: EmailOtpType }[];
  };
}

function fakeSupabase(options: {
  exchangeError?: AuthCallbackFailure | null;
  verifyError?: AuthCallbackFailure | null;
} = {}): FakeSupabase {
  const calls: FakeSupabase["calls"] = { exchanged: [], verified: [] };
  const client: AuthCallbackClient = {
    auth: {
      async exchangeCodeForSession(code: string) {
        calls.exchanged.push(code);
        return { error: options.exchangeError ?? null };
      },
      async verifyOtp(params: { token_hash: string; type: EmailOtpType }) {
        calls.verified.push(params);
        return { error: options.verifyError ?? null };
      },
    },
  };
  return { client, calls };
}

function callbackRequest(path: string, headers?: Record<string, string>): Request {
  return new Request(`http://0.0.0.0:3000${path}`, { headers });
}

describe("app origin resolution", () => {
  test("maps wildcard bind addresses to localhost", () => {
    assert.equal(normalizeAppOrigin("http://0.0.0.0:3000"), "http://localhost:3000");
    assert.equal(normalizeAppOrigin("http://[::]:3000"), "http://localhost:3000");
    assert.equal(normalizeAppOrigin("https://covo.example/path"), "https://covo.example");
    assert.equal(normalizeAppOrigin("javascript:alert(1)"), null);
  });

  test("uses a configured canonical origin first", () => {
    process.env.APP_ORIGIN = "http://localhost:3456";
    assert.equal(getConfiguredAppOrigin(), "http://localhost:3456");
    assert.equal(
      resolveRequestOrigin(callbackRequest("/auth/callback", { host: "0.0.0.0:3000" })),
      "http://localhost:3456",
    );
  });

  test("resolves forwarded headers and falls back to localhost", () => {
    assert.equal(
      resolveRequestOrigin(
        callbackRequest("/auth/callback", {
          "x-forwarded-host": "covo.example",
          "x-forwarded-proto": "https",
        }),
      ),
      "https://covo.example",
    );
    assert.equal(
      resolveRequestOrigin(callbackRequest("/auth/callback", { host: "0.0.0.0:3000" })),
      "http://localhost:3000",
    );
    // The request URL itself may contain the container bind address.
    assert.equal(resolveRequestOrigin(callbackRequest("/auth/callback")), "http://localhost:3000");
  });

  test("builds callback URLs without 0.0.0.0", () => {
    assert.equal(
      buildAuthCallbackUrl("http://0.0.0.0:3000", "/invite/abc"),
      "http://localhost:3000/auth/callback?next=%2Finvite%2Fabc",
    );
  });
});

describe("auth callback handling", () => {
  test("exchanges a PKCE code and redirects to localhost with next", async () => {
    const fake = fakeSupabase();
    const request = callbackRequest("/auth/callback?code=pkce-code&next=%2Finvite%2Fcrew");

    const outcome = await processAuthCallback(request, { supabase: fake.client });

    assert.equal(outcome.status, "success");
    assert.equal(outcome.path, "/invite/crew");
    assert.deepEqual(fake.calls.exchanged, ["pkce-code"]);
    assert.equal(
      resolveCallbackRedirectUrl(outcome, request).toString(),
      "http://localhost:3000/invite/crew",
    );
  });

  test("verifies an OTP token hash and redirects to localhost", async () => {
    const fake = fakeSupabase();
    const request = callbackRequest(
      "/auth/callback?token_hash=hash-1&type=email&next=%2Fgroups",
    );

    const outcome = await processAuthCallback(request, { supabase: fake.client });

    assert.equal(outcome.status, "success");
    assert.equal(outcome.path, "/groups");
    assert.deepEqual(fake.calls.verified, [{ token_hash: "hash-1", type: "email" }]);
    assert.equal(
      resolveCallbackRedirectUrl(outcome, request).toString(),
      "http://localhost:3000/groups",
    );
  });

  test("handles an expired token from Supabase without losing details", async () => {
    const fake = fakeSupabase();
    const request = callbackRequest(
      "/auth/callback?error=access_denied&error_code=otp_expired" +
        "&error_description=Email+link+is+invalid+or+has+expired&next=%2F",
    );

    const outcome = await processAuthCallback(request, { supabase: fake.client });

    assert.equal(outcome.status, "error");
    assert.equal(outcome.errorCode, "otp_expired");
    assert.equal(outcome.errorDescription, "Email link is invalid or has expired");
    const redirect = resolveCallbackRedirectUrl(outcome, request);
    assert.equal(redirect.origin, "http://localhost:3000");
    assert.equal(redirect.pathname, "/sign-in");
    assert.equal(redirect.searchParams.get("error"), "auth_callback_failed");
    assert.equal(redirect.searchParams.get("error_code"), "otp_expired");
    assert.equal(
      redirect.searchParams.get("error_description"),
      "Email link is invalid or has expired",
    );
    assert.equal(fake.calls.exchanged.length, 0);
    assert.match(
      getAuthCallbackMessage({
        error: "auth_callback_failed",
        errorCode: outcome.errorCode,
        errorDescription: outcome.errorDescription,
      }) ?? "",
      /expired/,
    );
  });

  test("keeps details when the code exchange fails", async () => {
    const fake = fakeSupabase({
      exchangeError: { code: "invalid_grant", message: "Invalid flow state" },
    });
    const request = callbackRequest("/auth/callback?code=bad-code");

    const outcome = await processAuthCallback(request, { supabase: fake.client });

    assert.equal(outcome.status, "error");
    assert.equal(outcome.errorCode, "invalid_grant");
    const redirect = resolveCallbackRedirectUrl(outcome, request);
    assert.equal(redirect.origin, "http://localhost:3000");
    assert.equal(redirect.searchParams.get("error"), "auth_callback_failed");
    assert.equal(redirect.searchParams.get("error_code"), "invalid_grant");
    assert.equal(redirect.searchParams.get("error_description"), "Invalid flow state");
  });

  test("handles an invalid OTP token hash", async () => {
    const fake = fakeSupabase({
      verifyError: { code: "otp_expired", message: "Token has expired or is invalid" },
    });
    const request = callbackRequest("/auth/callback?token_hash=bad&type=email");

    const outcome = await processAuthCallback(request, { supabase: fake.client });

    assert.equal(outcome.status, "error");
    assert.equal(outcome.errorCode, "otp_expired");
    const redirect = resolveCallbackRedirectUrl(outcome, request);
    assert.equal(redirect.origin, "http://localhost:3000");
    assert.equal(redirect.searchParams.get("error_code"), "otp_expired");
    assert.match(
      getAuthCallbackMessage({ errorCode: "otp_expired", errorDescription: "Token has expired" }) ?? "",
      /expired/,
    );
  });

  test("handles a callback with no code or token", async () => {
    const fake = fakeSupabase();
    const request = callbackRequest("/auth/callback");

    const outcome = await processAuthCallback(request, { supabase: fake.client });

    assert.equal(outcome.status, "error");
    const redirect = resolveCallbackRedirectUrl(outcome, request);
    assert.equal(redirect.origin, "http://localhost:3000");
    assert.equal(redirect.searchParams.get("error"), "auth_callback_failed");
    assert.equal(fake.calls.exchanged.length, 0);
    assert.equal(fake.calls.verified.length, 0);
  });

  test("handles missing Supabase config", async () => {
    const request = callbackRequest("/auth/callback?code=abc");

    const outcome = await processAuthCallback(request, { supabase: null });

    assert.equal(outcome.status, "error");
    assert.equal(outcome.path, "/sign-in?error=supabase_not_configured");
    assert.equal(
      resolveCallbackRedirectUrl(outcome, request).toString(),
      "http://localhost:3000/sign-in?error=supabase_not_configured",
    );
  });

  test("parses Supabase error details from the URL fragment", () => {
    const info = parseAuthCallbackHash(
      "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired",
    );
    assert.equal(info.error, "access_denied");
    assert.equal(info.errorCode, "otp_expired");
    assert.equal(info.errorDescription, "Email link is invalid or has expired");
    assert.match(getAuthCallbackMessage(info) ?? "", /expired/);
  });
});
