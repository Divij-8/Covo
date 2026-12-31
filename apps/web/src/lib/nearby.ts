import { km } from "./adventures.ts";
import type { PlaceSummary } from "./types.ts";

export type Center = [number, number];

export function distanceFrom(center: Center, place: PlaceSummary) {
  return place.latitude == null || place.longitude == null
    ? Infinity
    : km(center, [place.latitude, place.longitude]);
}

// Deal from shuffled category piles so a street full of restaurants doesn't
// bury the parks and cafés. Each place appears once before the deck repeats.
export function nearbyDeck(
  places: PlaceSummary[],
  center: Center,
  radius: number,
) {
  const piles = new Map<string, PlaceSummary[]>();
  const seen = new Set<string>();
  for (const place of places) {
    if (
      !(distanceFrom(center, place) <= radius) ||
      seen.has(place.provider_place_id)
    )
      continue;
    seen.add(place.provider_place_id);
    const pile = piles.get(place.category) ?? [];
    pile.splice(Math.floor(Math.random() * (pile.length + 1)), 0, place);
    piles.set(place.category, pile);
  }
  const deck: PlaceSummary[] = [];
  while (piles.size) {
    for (const [category, pile] of piles) {
      deck.push(pile.pop()!);
      if (!pile.length) piles.delete(category);
    }
  }
  return deck;
}
