"use client";

import { ArrowUpRight, MapPin, Star } from "lucide-react";
import Link from "next/link";

import { GooglePlace } from "./places/google-place";
import { ProviderPhoto } from "@/components/places/provider-photo";
import { SavePlaceButton } from "@/components/places/save-place-button";
import { Badge } from "@/components/ui/badge";
import { getCategory } from "@/lib/categories";
import { formatRating, placeDetailHref } from "@/lib/places";
import type { PlaceSummary } from "@/lib/types";

/** Card for a provider search result, with save action and attribution. */
export function PlaceCard({
  place,
  map,
}: {
  place: PlaceSummary;
  map?: boolean;
}) {
  const category = getCategory(place.category);
  if (!category) {
    return null;
  }
  const Icon = category.icon;
  const rating = formatRating(place.rating);
  const href = placeDetailHref(place);
  const location = [place.area, place.city].filter(Boolean).join(", ");

  return (
    <article className="group flex flex-col overflow-hidden rounded-[1.8rem] border border-border bg-card shadow-[0_24px_60px_-40px_rgba(60,35,15,0.45)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_30px_60px_-32px_rgba(60,35,15,0.45)]">
      <GooglePlace place={place} map={map} inset>
        <div
          className={`relative flex h-40 items-end overflow-hidden bg-gradient-to-br p-4 ${category.theme.surface}`}
        >
          <ProviderPhoto
            category={place.category}
            provider={place.provider}
            photoRef={place.photo_ref}
            alt={`Photo of ${place.name}`}
            className="absolute inset-0 size-full opacity-90"
          />
          <span
            aria-hidden="true"
            className="absolute -top-10 -right-8 size-36 rounded-full border border-white/40"
          />
          <span
            aria-hidden="true"
            className={`relative grid size-12 place-items-center rounded-2xl shadow-lg ${category.theme.chip}`}
          >
            <Icon className="size-5" strokeWidth={2} aria-hidden="true" />
          </span>
          <div className="absolute top-4 right-4 flex items-center gap-1.5">
            {place.is_fixture ? (
              <Badge variant="solid" className="bg-ink/80 backdrop-blur">
                Fixture
              </Badge>
            ) : null}
            {rating && place.is_fixture ? (
              <Badge variant="solid" className="bg-ink/80 backdrop-blur">
                <Star className="size-3 fill-current" aria-hidden="true" />
                {rating}{" "}
                {place.rating_count ? "(" + place.rating_count + ")" : ""}
              </Badge>
            ) : null}
          </div>
        </div>
      </GooglePlace>
      <div className="flex flex-1 flex-col p-5">
        <p className="text-[0.68rem] font-bold tracking-[0.16em] text-muted-foreground uppercase">
          {category.label}
        </p>
        <h3 className="mt-1.5 font-display text-xl leading-snug font-semibold tracking-tight">
          <Link href={href} className="hover:text-primary">
            {place.name}
          </Link>
        </h3>
        {location ? (
          <p className="mt-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
            <MapPin className="size-3.5" aria-hidden="true" />
            {location}
          </p>
        ) : null}
        {place.address ? (
          <p className="mt-3 line-clamp-2 flex-1 text-sm leading-relaxed text-muted-foreground">
            {place.address}
          </p>
        ) : (
          <div className="flex-1" />
        )}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
          <SavePlaceButton
            target={{
              place_id: place.place_id,
              provider: place.provider,
              provider_place_id: place.provider_place_id,
            }}
          />
          <Link
            href={href}
            className="inline-flex items-center gap-1 text-xs font-semibold text-foreground/70 transition-colors hover:text-primary"
          >
            View details
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
        <p className="mt-3 text-[0.68rem] text-muted-foreground">
          {place.attribution.is_fixture ? (
            "Covo development fixture, not a real place"
          ) : place.attribution.url ? (
            <a
              href={place.attribution.url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-border underline-offset-2 hover:text-foreground"
            >
              Place data: {place.attribution.text}
            </a>
          ) : (
            `Place data: ${place.attribution.text}`
          )}
        </p>
      </div>
    </article>
  );
}
