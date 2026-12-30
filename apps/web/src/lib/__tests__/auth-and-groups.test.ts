import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";

import type { AuthError } from "@supabase/supabase-js";

import {
  ApiError,
  apiFetch,
  demoTokenFor,
  getInvitationErrorMessage,
  safeNextPath,
} from "../api-client.ts";
import { friendlyAuthMessage } from "../auth-errors.ts";
import { buildAuthCallbackUrl } from "../auth-redirect.ts";
import { canManageGroup, ROLE_LABEL } from "../groups.ts";
import { extractInviteToken } from "../invite.ts";

describe("safeNextPath", () => {
  test("keeps same-origin relative paths", () => {
    assert.equal(safeNextPath("/groups/new"), "/groups/new");
    assert.equal(safeNextPath("/invite/abc?x=1"), "/invite/abc?x=1");
  });

  test("rejects external and malformed targets", () => {
    assert.equal(safeNextPath("https://evil.example"), null);
    assert.equal(safeNextPath("//evil.example"), null);
    assert.equal(safeNextPath("/\\evil.example"), null);
    assert.equal(safeNextPath(""), null);
    assert.equal(safeNextPath(null), null);
  });
});

describe("buildAuthCallbackUrl", () => {
  test("keeps a safe next path in the callback URL", () => {
    assert.equal(
      buildAuthCallbackUrl("http://localhost:3000", "/invite/abc"),
      "http://localhost:3000/auth/callback?next=%2Finvite%2Fabc",
    );
    assert.equal(
      buildAuthCallbackUrl("http://localhost:3000"),
      "http://localhost:3000/auth/callback",
    );
  });

  test("drops unsafe next targets", () => {
    assert.equal(
      buildAuthCallbackUrl("http://localhost:3000", "https://evil.example"),
      "http://localhost:3000/auth/callback",
    );
  });
});

describe("extractInviteToken", () => {
  const token = "abcdEFGH1234_-abcdEFGH1234_-abcd";

  test("accepts full links, paths and raw tokens", () => {
    assert.equal(extractInviteToken(`https://covo.example/invite/${token}`), token);
    assert.equal(extractInviteToken(`/invite/${token}`), token);
    assert.equal(extractInviteToken(token), token);
  });

  test("rejects malformed input", () => {
    assert.equal(extractInviteToken(""), null);
    assert.equal(extractInviteToken("https://covo.example/groups/123"), null);
    assert.equal(extractInviteToken("https://covo.example/invite/"), null);
    assert.equal(extractInviteToken("too-short"), null);
    assert.equal(extractInviteToken("not a link at all"), null);
  });
});

describe("friendlyAuthMessage", () => {
  function authError(code: string, message: string): AuthError {
    return { code, message } as AuthError;
  }

  test("maps common Supabase errors to friendly copy", () => {
    assert.match(
      friendlyAuthMessage(authError("invalid_credentials", "Invalid login credentials")),
      /do not match/,
    );
    assert.match(
      friendlyAuthMessage(authError("email_not_confirmed", "Email not confirmed")),
      /Confirm your email/,
    );
    assert.match(
      friendlyAuthMessage(authError("user_already_exists", "User already registered")),
      /already exists/,
    );
    assert.match(
      friendlyAuthMessage(authError("weak_password", "Password should be at least 6 characters")),
      /at least 6 characters/,
    );
  });

  test("handles missing errors", () => {
    assert.match(friendlyAuthMessage(null), /Something went wrong/);
  });
});

describe("invitation error copy", () => {
  test("maps backend invitation codes", () => {
    assert.match(
      getInvitationErrorMessage(new ApiError(410, "invitation_expired", "Expired.")),
      /expired/,
    );
    assert.match(
      getInvitationErrorMessage(new ApiError(410, "invitation_revoked", "Revoked.")),
      /revoked/,
    );
    assert.match(
      getInvitationErrorMessage(new ApiError(409, "already_member", "Already.")),
      /already a member/,
    );
    assert.match(
      getInvitationErrorMessage(new ApiError(404, "invitation_not_found", "Missing.")),
      /not valid/,
    );
  });
});

describe("group role helpers", () => {
  test("only owners and admins manage a group", () => {
    assert.equal(canManageGroup("owner"), true);
    assert.equal(canManageGroup("admin"), true);
    assert.equal(canManageGroup("member"), false);
    assert.equal(canManageGroup(undefined), false);
    assert.deepEqual(ROLE_LABEL, { owner: "Owner", admin: "Admin", member: "Member" });
  });
});

describe("apiFetch", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  test("sends bearer token and JSON body, then parses the response", async () => {
    let seenUrl = "";
    let seenInit: RequestInit | undefined;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seenUrl = String(input);
      seenInit = init;
      return new Response(JSON.stringify({ id: "group-1", role: "owner" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const result = await apiFetch<{ id: string; role: string }>("/api/v1/groups", {
      method: "POST",
      token: "access-token",
      body: { name: "Crew" },
    });

    assert.deepEqual(result, { id: "group-1", role: "owner" });
    assert.match(seenUrl, /\/api\/v1\/groups$/);
    assert.equal(seenInit?.method, "POST");
    const headers = seenInit?.headers as Record<string, string>;
    assert.equal(headers.Authorization, "Bearer access-token");
    assert.equal(headers["Content-Type"], "application/json");
    assert.equal(seenInit?.body, JSON.stringify({ name: "Crew" }));
  });

  test("sends the demo subject header instead of a bearer token for demo sessions", async () => {
    let headersSeen: Record<string, string> = {};
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      headersSeen = init?.headers as Record<string, string>;
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    await apiFetch("/api/v1/me", { token: demoTokenFor("demo@covo.local") });
    assert.equal(headersSeen["X-Dev-Auth-Subject"], "demo@covo.local");
    assert.equal(headersSeen.Authorization, undefined);
  });

  test("does not send Authorization without a token", async () => {
    let headersSeen: Record<string, string> = {};
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      headersSeen = init?.headers as Record<string, string>;
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    await apiFetch("/api/v1/health");
    assert.equal(headersSeen.Authorization, undefined);
  });

  test("turns structured backend errors into ApiError", async () => {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          error: {
            code: "invitation_expired",
            message: "This invitation has expired.",
            request_id: "req-1",
          },
        }),
        { status: 410, headers: { "Content-Type": "application/json" } },
      )) as typeof fetch;

    await assert.rejects(
      apiFetch("/api/v1/invitations/accept", { method: "POST", body: { token: "t" } }),
      (error: unknown) => {
        assert.ok(error instanceof ApiError);
        assert.equal(error.status, 410);
        assert.equal(error.code, "invitation_expired");
        assert.equal(error.message, "This invitation has expired.");
        assert.equal(error.requestId, "req-1");
        return true;
      },
    );
  });

  test("handles 204 responses and network failures", async () => {
    globalThis.fetch = (async () => new Response(null, { status: 204 })) as typeof fetch;
    assert.equal(await apiFetch<void>("/api/v1/groups/1/leave", { method: "POST" }), undefined);

    globalThis.fetch = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    await assert.rejects(
      apiFetch("/api/v1/me"),
      (error: unknown) => error instanceof ApiError && error.code === "network_error",
    );
  });
});
