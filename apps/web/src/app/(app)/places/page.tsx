import type { Metadata } from "next";

import { PlacesExplorer } from "@/components/places/places-explorer";
import { SavedPlacesSection } from "@/components/places/saved-places-section";
import { normalizeCategory } from "@/lib/categories";

export const metadata: Metadata = {
  title: "Places",
  description: "Discover places and see what your group has saved.",
};

interface PlacesPageProps {
  searchParams: Promise<{
    q?: string | string[];
    category?: string | string[];
  }>;
}

export default async function PlacesPage({ searchParams }: PlacesPageProps) {
  const params = await searchParams;
  const rawQuery = Array.isArray(params.q) ? params.q[0] : params.q;
  const rawCategory = Array.isArray(params.category)
    ? params.category[0]
    : params.category;
  const initialCategory = normalizeCategory(rawCategory);
  const initialQuery = (rawQuery ?? "").slice(0, 120);

  return (
    <div className="min-h-[70vh]">
      <header className="travel-banner places-banner">
        <p className="text-[0.7rem] font-bold tracking-[0.18em] text-primary uppercase">
          Our Places
        </p>
        <h1 className="mt-2 font-display text-4xl leading-[1.05] font-semibold tracking-tight sm:text-5xl">
          Find the next spot
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-white/85">
          Search Hyderabad or{" "}
          <a href="#saved" className="underline underline-offset-4">
            jump to your group’s saved places
          </a>
          .
        </p>
      </header>

      <div className="mt-8">
        <PlacesExplorer
          key={initialQuery + initialCategory}
          initialCategory={initialCategory}
          initialQuery={initialQuery}
        />
      </div>

      <SavedPlacesSection />
    </div>
  );
}
