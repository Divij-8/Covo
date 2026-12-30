import type { DiscoveryCategory } from "./types.ts";

export const CATEGORY_KEYS: readonly DiscoveryCategory[] = [
  "food",
  "cafes",
  "activities",
  "viewpoints",
  "hidden_gems",
  "ride_destinations",
];

/** Old preview category keys kept so existing links still work. */
export const CATEGORY_ALIASES: Readonly<Record<string, DiscoveryCategory>> = {
  eat: "food",
  cafe: "cafes",
  rides: "ride_destinations",
  ride: "ride_destinations",
  explore: "viewpoints",
  surprise: "hidden_gems",
  hidden: "hidden_gems",
  gems: "hidden_gems",
};

export function normalizeCategory(
  value: string | null | undefined,
): DiscoveryCategory | undefined {
  if (!value) return undefined;
  const key = value.trim().toLowerCase();
  const aliased = CATEGORY_ALIASES[key];
  if (aliased) return aliased;
  return CATEGORY_KEYS.find((category) => category === key);
}
