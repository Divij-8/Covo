import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";

import { isDemoAuthEnabled, normalizeDemoSubject } from "../demo-auth.ts";

const ENV_KEYS = [
  "NEXT_PUBLIC_DEMO_AUTH",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
] as const;

const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

function setEnv(values: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>>) {
  for (const key of ENV_KEYS) {
    const value = key in values ? values[key] : undefined;
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

describe("demo auth", () => {
  afterEach(() => {
    for (const key of ENV_KEYS) {
      const value = originalEnv[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  test("normalizes demo identities", () => {
    assert.equal(normalizeDemoSubject("  Demo@Covo.local "), "demo@covo.local");
    assert.equal(normalizeDemoSubject("friend@covo.local"), "friend@covo.local");
    assert.equal(normalizeDemoSubject("Asha"), "asha");
  });

  test("rejects invalid demo identities", () => {
    assert.equal(normalizeDemoSubject(""), null);
    assert.equal(normalizeDemoSubject("a"), null);
    assert.equal(normalizeDemoSubject("bad name"), null);
    assert.equal(normalizeDemoSubject("<script>"), null);
    assert.equal(normalizeDemoSubject("x".repeat(81)), null);
  });

  test("turns on only with the flag and without Supabase", () => {
    setEnv({
      NEXT_PUBLIC_DEMO_AUTH: "true",
      NEXT_PUBLIC_SUPABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
    });
    assert.equal(isDemoAuthEnabled(), true);

    setEnv({ NEXT_PUBLIC_DEMO_AUTH: "1" });
    assert.equal(isDemoAuthEnabled(), true);

    setEnv({ NEXT_PUBLIC_DEMO_AUTH: "false" });
    assert.equal(isDemoAuthEnabled(), false);
  });

  test("turns off automatically when Supabase is configured", () => {
    setEnv({
      NEXT_PUBLIC_DEMO_AUTH: "true",
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
    });
    assert.equal(isDemoAuthEnabled(), false);
  });
});
