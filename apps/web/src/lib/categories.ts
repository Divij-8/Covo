import {
  Bike,
  Coffee,
  Compass,
  Gem,
  Sparkles,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";

import type { DiscoveryCategory } from "@/lib/types";
import { CATEGORY_ALIASES, normalizeCategory } from "@/lib/place-categories";

export type { DiscoveryCategory };
export { CATEGORY_ALIASES, normalizeCategory };

export type CategoryTone = "terracotta" | "teal" | "sand" | "plum";

export interface CategoryTheme {
  /** Tailwind classes for the full card background gradient. */
  surface: string;
  /** Text color on the tinted surface. */
  ink: string;
  /** Icon chip colors. */
  chip: string;
  /** Small decorative ring color. */
  ring: string;
}

export interface CategoryDefinition {
  key: DiscoveryCategory;
  label: string;
  description: string;
  icon: LucideIcon;
  theme: CategoryTheme;
  tone: CategoryTone;
}

export const CATEGORIES: readonly CategoryDefinition[] = [
  {
    key: "food",
    label: "Food",
    description: "Biryani spots, chai stalls and late-night bites",
    icon: UtensilsCrossed,
    tone: "terracotta",
    theme: {
      surface: "from-[#f8d8c2] via-[#f3bd9b] to-[#e99364]",
      ink: "text-[#4a1c0c]",
      chip: "bg-[#b8431d] text-[#fff4ec]",
      ring: "border-white/45",
    },
  },
  {
    key: "cafes",
    label: "Cafés",
    description: "Slow coffee, terrace seats and good conversation",
    icon: Coffee,
    tone: "sand",
    theme: {
      surface: "from-[#f3e7ba] via-[#ead68a] to-[#d3b957]",
      ink: "text-[#42320a]",
      chip: "bg-[#8a6c1b] text-[#fffbea]",
      ring: "border-white/50",
    },
  },
  {
    key: "activities",
    label: "Activities",
    description: "Bowling, museums, games and things to do together",
    icon: Sparkles,
    tone: "teal",
    theme: {
      surface: "from-[#d3e8e1] via-[#aad4c8] to-[#74b2a3]",
      ink: "text-[#0e352e]",
      chip: "bg-[#15564c] text-[#effaf7]",
      ring: "border-white/45",
    },
  },
  {
    key: "viewpoints",
    label: "Viewpoints",
    description: "Hilltops, lakesides and sunset spots",
    icon: Compass,
    tone: "sand",
    theme: {
      surface: "from-[#f3e7ba] via-[#ead68a] to-[#d3b957]",
      ink: "text-[#42320a]",
      chip: "bg-[#8a6c1b] text-[#fffbea]",
      ring: "border-white/50",
    },
  },
  {
    key: "hidden_gems",
    label: "Hidden Gems",
    description: "Old streets, local markets and quiet corners",
    icon: Gem,
    tone: "plum",
    theme: {
      surface: "from-[#e9d9f4] via-[#d7bce9] to-[#bd96da]",
      ink: "text-[#33204a]",
      chip: "bg-[#6b3f9a] text-[#faf5ff]",
      ring: "border-white/45",
    },
  },
  {
    key: "ride_destinations",
    label: "Ride Destinations",
    description: "Weekend routes and pit stops worth the ride",
    icon: Bike,
    tone: "teal",
    theme: {
      surface: "from-[#d3e8e1] via-[#aad4c8] to-[#74b2a3]",
      ink: "text-[#0e352e]",
      chip: "bg-[#15564c] text-[#effaf7]",
      ring: "border-white/45",
    },
  },
];

export function getCategory(
  key: string | undefined,
): CategoryDefinition | undefined {
  const normalized = normalizeCategory(key);
  if (!normalized) return undefined;
  return CATEGORIES.find((category) => category.key === normalized);
}
