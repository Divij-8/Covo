import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { ApiError } from "../api-client.ts";
import { CATEGORY_ALIASES, normalizeCategory } from "../place-categories.ts";
import {
  buildSavePlaceBody,
  formatCoordinates,
  formatRating,
  getPlaceErrorMessage,
  isAlreadySavedError,
  mapLinkUrl,
  placeDetailHref,
} from "../places.ts";

describe("discovery categories", () => {
  test("accepts the six canonical categories", () => {
    assert.equal(normalizeCategory("food"), "food");
    assert.equal(normalizeCategory("cafes"), "cafes");
    assert.equal(normalizeCategory("activities"), "activities");
    assert.equal(normalizeCategory("viewpoints"), "viewpoints");
    assert.equal(normalizeCategory("hidden_gems"), "hidden_gems");
    assert.equal(normalizeCategory("ride_destinations"), "ride_destinations");
  });

  test("maps old preview keys and ignores unknown values", () => {
    assert.equal(normalizeCategory("eat"), "food");
    assert.equal(normalizeCategory("ride"), "ride_destinations");
    assert.equal(normalizeCategory("explore"), "viewpoints");
    assert.equal(normalizeCategory("surprise"), "hidden_gems");
    assert.equal(normalizeCategory(" Food "), "food");
    assert.equal(normalizeCategory("nightlife"), undefined);
    assert.equal(normalizeCategory(""), undefined);
    assert.equal(normalizeCategory(undefined), undefined);
    assert.equal(CATEGORY_ALIASES.eat, "food");
  });
});

describe("place helpers", () => {
  test("builds internal or provider-preview detail links", () => {
    assert.equal(
      placeDetailHref({
        place_id: "11111111-1111-1111-1111-111111111111",
        provider: "ola_maps",
        provider_place_id: "external-1",
      }),
      "/places/11111111-1111-1111-1111-111111111111",
    );
    assert.equal(
      placeDetailHref({
        place_id: null,
        provider: "ola_maps",
        provider_place_id: "abc/def",
      }),
      "/places/p/ola_maps/abc%2Fdef",
    );
  });

  test("formats ratings and coordinates safely", () => {
    assert.equal(formatRating(4.25), "4.3");
    assert.equal(formatRating(null), null);
    assert.equal(formatRating(Number.NaN), null);
    assert.equal(
      formatCoordinates(17.385, 78.4867),
      "17.38500, 78.48670",
    );
    assert.equal(formatCoordinates(null, 78.4), null);
    assert.equal(
      mapLinkUrl(17.385, 78.4867),
      "https://www.openstreetmap.org/?mlat=17.385&mlon=78.4867#map=16/17.385/78.4867",
    );
    assert.equal(mapLinkUrl(undefined, 78.4), null);
  });

  test("save body prefers the internal place id", () => {
    assert.deepEqual(
      buildSavePlaceBody({
        place_id: "internal-id",
        provider: "ola_maps",
        provider_place_id: "ext",
      }),
      { place_id: "internal-id" },
    );
    assert.deepEqual(
      buildSavePlaceBody({
        place_id: null,
        provider: "ola_maps",
        provider_place_id: "ext",
      }),
      { provider: "ola_maps", provider_place_id: "ext" },
    );
  });

  test("maps place error codes to friendly text", () => {
    assert.match(
      getPlaceErrorMessage(
        new ApiError(503, "places_provider_not_configured", "raw"),
      ),
      /not connected yet/,
    );
    assert.match(getPlaceErrorMessage(new ApiError(404, "place_not_found", "raw")), /not found/);
    assert.match(
      getPlaceErrorMessage(new Error("Your session has ended.")),
      /session has ended/,
    );
    assert.equal(
      getPlaceErrorMessage(new ApiError(502, "unknown_code", "Safe server message")),
      "Safe server message",
    );
  });

  test("recognises an already-saved response", () => {
    assert.equal(
      isAlreadySavedError(new ApiError(409, "place_already_saved", "Already saved.")),
      true,
    );
    assert.equal(
      isAlreadySavedError(new ApiError(409, "conflict", "Other conflict.")),
      false,
    );
    assert.equal(isAlreadySavedError(new Error("plain")), false);
  });
});
