import assert from "node:assert/strict";
import { test } from "node:test";
import { nearbyDeck } from "../nearby.ts";
import type { PlaceSummary } from "../types.ts";

test("nearby picks follow the current center and rotate through distinct categories", () => {
  const places = Array.from(
    { length: 24 },
    (_, i) =>
      ({
        provider_place_id: String(i),
        latitude: i === 23 ? 17.36 : 17.44,
        longitude: 78.38,
        category: i === 22 ? "activities" : "food",
      }) as PlaceSummary,
  );
  const deck = nearbyDeck([...places, ...places], [17.44, 78.38], 5);
  assert.equal(deck.length, 23);
  assert.equal(deck[1]?.category, "activities");
  assert.equal(
    new Set(deck.slice(0, 16).map((p) => p.provider_place_id)).size,
    16,
  );
  assert.deepEqual(nearbyDeck(places, [17.36, 78.38], 5), [places[23]]);
});
