import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";

import { readStoredGroupId, rememberActiveGroup } from "../active-group.ts";

function installFakeWindow(): Map<string, string> {
  const store = new Map<string, string>();
  const fakeLocalStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
  (globalThis as unknown as { window?: unknown }).window = {
    localStorage: fakeLocalStorage,
  };
  return store;
}

describe("active group persistence", () => {
  afterEach(() => {
    delete (globalThis as unknown as { window?: unknown }).window;
  });

  test("remembers the selected group for the next visit", () => {
    installFakeWindow();
    assert.equal(readStoredGroupId(), null);

    rememberActiveGroup("group-123");
    assert.equal(readStoredGroupId(), "group-123");

    rememberActiveGroup("group-456");
    assert.equal(readStoredGroupId(), "group-456");
  });

  test("does nothing when localStorage is unavailable", () => {
    assert.equal(readStoredGroupId(), null);
    assert.doesNotThrow(() => rememberActiveGroup("group-123"));
  });

  test("survives blocked storage", () => {
    (globalThis as unknown as { window?: unknown }).window = {
      localStorage: {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {
          throw new Error("blocked");
        },
      },
    };
    assert.equal(readStoredGroupId(), null);
    assert.doesNotThrow(() => rememberActiveGroup("group-123"));
  });
});
