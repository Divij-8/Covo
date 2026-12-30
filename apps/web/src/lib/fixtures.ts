import type { DiscoveryCategory } from "@/lib/categories";

/**
 * Legacy type kept for the old fixture-only card preview.
 * The Places module now loads real provider data. Fixture provider rows live
 * on the backend and are disabled by default.
 */
export interface PlaceFixture {
  id: string;
  name: string;
  category: DiscoveryCategory;
  area: string;
  blurb: string;
  tag: string;
}
