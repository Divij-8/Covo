import assert from "node:assert/strict";
import { test } from "node:test";
import {
  consensus,
  dayPlan,
  directions,
  km,
  parseShare,
  rankGuide,
} from "../adventures.ts";
import type { PlaceSummary, SavedPlaceRead } from "../types.ts";

test("schedule counts each member once and respects time zones", () => {
  const a = "2027-01-01T10:00:00+05:30";
  const b = "2027-01-01T04:30:00Z";
  assert.deepEqual(
    consensus([
      { slots: [a, b], limit: 800 },
      { slots: [b], limit: 400 },
    ]),
    { slots: [[Date.parse(a), 2]], limit: 400 },
  );
});
test("links, captions and malformed imports", () => {
  assert.equal(
    parseShare("https://maps.google.com/maps/place/City+Cafe").name,
    "City Cafe",
  );
  assert.deepEqual(
    parseShare("New spot\n📍 Jubilee Hills\nhttps://instagram.com/reel/id/"),
    { url: "https://instagram.com/reel/id/", name: "Jubilee Hills" },
  );
  assert.equal(parseShare("https://instagram.com/reel/id/").name, "");
});
test("directions preserve route order and unicode", () => {
  const url = new URL(
    directions(
      [
        { name: "Tea & toast", day: 1 },
        { name: "Conçu", day: 1 },
      ],
      "Home",
      true,
    ),
  );
  assert.equal(url.searchParams.get("waypoints"), "Tea & toast");
  assert.equal(url.searchParams.get("destination"), "Conçu");
  assert.equal(url.searchParams.get("origin"), "Home");
  assert.equal(url.searchParams.get("travelmode"), "two-wheeler");
  assert.ok(Math.abs(km([0, 0], [0, 1]) - 111.2) < 0.1);
});
test("picks use preferences, history and hard budget/time limits", () => {
  const guide = [
    {
      provider_place_id: "lake",
      category: "viewpoints",
      area: "Lake",
      latitude: 17.4,
      longitude: 78.4,
    },
    {
      provider_place_id: "cafe",
      category: "cafes",
      area: "Hills",
      latitude: 17.4,
      longitude: 78.4,
    },
  ] as PlaceSummary[];
  const ranked = rankGuide(
    guide,
    [{ category: "cafes" } as SavedPlaceRead],
    [],
    -1,
    0,
    "",
  );
  assert.equal(ranked[0]?.place.category, "cafes");
  assert.equal(rankGuide(guide, [], [], 0, 0, "").length, 0);
  assert.equal(rankGuide(guide, [], [], 500, 60, "Hills").length, 0);
  assert.equal(
    rankGuide(guide, [], [], -1, 0, "", {
      budget_max: null,
      preferred_categories: ["cafes"],
    })[0]?.place.category,
    "cafes",
  );
  assert.equal(dayPlan(ranked, 599, 200, false).length, 1);
  assert.equal(dayPlan(ranked, 600, 200, false).length, 2);
});
