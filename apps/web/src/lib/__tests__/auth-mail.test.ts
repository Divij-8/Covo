import assert from "node:assert/strict";
import { test } from "node:test";
import { requestAuthMail } from "../auth-mail.ts";
import { processAuthCallback } from "../auth-callback.ts";

const origin = "http://localhost:3000";
const email = "friend@example.invalid";
type Auth = Parameters<typeof requestAuthMail>[0];

test("password recovery only requests a reset and targets the password screen", async () => {
  let calls = 0;
  const auth = {
    resetPasswordForEmail: async (address, options) => {
      calls++;
      assert.equal(address, email);
      assert.equal(options?.redirectTo, origin + "/auth/recovery");
      return { data: {}, error: null };
    },
    resend: async () => {
      throw Error("unexpected resend");
    },
  } satisfies Auth;
  assert.equal(await requestAuthMail(auth, "reset", " " + email, origin), null);
  assert.equal(calls, 1);
});
test("signup resend preserves a pending invitation", async () => {
  let args: unknown;
  const auth = {
    resend: async (params) => {
      args = params;
      return { data: { user: null, session: null }, error: null };
    },
    resetPasswordForEmail: async () => {
      throw Error("unexpected reset");
    },
  } satisfies Auth;
  assert.equal(
    await requestAuthMail(auth, "confirmation", email, origin, "/invite/abc"),
    null,
  );
  assert.deepEqual(args, {
    type: "signup",
    email,
    options: {
      emailRedirectTo: origin + "/auth/callback?next=%2Finvite%2Fabc",
    },
  });
});
test("invalid addresses, rejected SMTP and throttling don't show success", async () => {
  const auth = {
    resetPasswordForEmail: async () => ({
      error: { code: "email_address_not_authorized", message: "rejected" },
    }),
    resend: async () => ({
      error: { code: "over_email_send_rate_limit", message: "rate limit" },
    }),
  } as unknown as Auth;
  assert.match(
    (await requestAuthMail(auth, "reset", "invalid", origin)) ?? "",
    /valid email/,
  );
  assert.match(
    (await requestAuthMail(auth, "reset", email, origin)) ?? "",
    /SMTP/,
  );
  assert.match(
    (await requestAuthMail(auth, "confirmation", email, origin)) ?? "",
    /sending limit/,
  );
});
test("both recovery callbacks lead to password entry, even with no next parameter", async () => {
  const supabase = {
    auth: {
      exchangeCodeForSession: async () => ({
        data: { redirectType: "recovery" },
        error: null,
      }),
      verifyOtp: async () => ({ error: null }),
    },
  };
  for (const query of ["code=mock", "type=recovery&token_hash=mock"]) {
    const outcome = await processAuthCallback(
      new Request(origin + "/auth/callback?" + query),
      { supabase },
    );
    assert.equal(outcome.path, "/reset-password");
  }
});

import { recoveryDestination } from "../auth-mail.ts";
import { getAuthCallbackMessage } from "../auth-errors.ts";

test("pasted recovery links use only the configured project and callback", () => {
  const project = "https://example.supabase.co";
  const token = "pkce_" + "a".repeat(64);
  const link = project + "/auth/v1/verify?type=recovery&token=" + token;
  const valid = recoveryDestination(
    link + "&redirect_to=https://other.invalid",
    project,
    origin,
  );
  assert.ok(valid);
  assert.equal(
    new URL(valid).searchParams.get("redirect_to"),
    origin + "/auth/recovery",
  );
  for (const bad of [
    "invalid",
    link.replace("example.", "other."),
    link.replace("recovery", "signup"),
    link.replace(token, "123"),
  ]) {
    assert.equal(recoveryDestination(bad, project, origin), null);
  }
});

test("recovery errors return to password help, never another confirmation prompt", async () => {
  for (const path of [
    "/auth/recovery?error=access_denied&error_code=otp_expired",
    "/auth/callback?next=%2Freset-password&error=access_denied",
    "/auth/recovery?code=missing-verifier",
  ]) {
    const result = await processAuthCallback(new Request(origin + path), {
      supabase: {
        auth: {
          exchangeCodeForSession: async () => ({
            error: { code: "bad_code_verifier" },
          }),
          verifyOtp: async () => ({ error: null }),
        },
      },
    });
    assert.equal(result.path, "/reset-password?error=recovery_failed");
    assert.equal(result.status, "error");
  }
  const message = getAuthCallbackMessage({ errorCode: "otp_expired" })!;
  assert.doesNotMatch(message, /confirmation/);
  assert.match(message, /Forgot password/);
});

test("dedicated recovery route opens password entry even without redirect metadata", async () => {
  const result = await processAuthCallback(
    new Request(origin + "/auth/recovery?code=mock&next=/groups"),
    {
      supabase: {
        auth: {
          exchangeCodeForSession: async () => ({ error: null }),
          verifyOtp: async () => ({ error: null }),
        },
      },
    },
  );
  assert.equal(result.path, "/reset-password");
});
