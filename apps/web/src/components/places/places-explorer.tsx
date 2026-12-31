"use client";

import { CircleAlert, RotateCcw, Search, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { EmptyState } from "@/components/empty-state";
import { PinMap } from "./pin-map";
import { placeDetailHref } from "@/lib/places";
import { PlaceCard } from "@/components/place-card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api-client";
import {
  CATEGORIES,
  getCategory,
  type DiscoveryCategory,
} from "@/lib/categories";
import { getPlaceErrorMessage } from "@/lib/places";
import type { PlaceSummary, SearchResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

interface AppliedSearch {
  query: string;
  category: DiscoveryCategory | undefined;
  location: string;
}

interface PlacesExplorerProps {
  initialCategory?: DiscoveryCategory;
  initialQuery?: string;
}

export function PlacesExplorer({
  initialCategory,
  initialQuery = "",
}: PlacesExplorerProps) {
  const { getAccessToken } = useAuth();
  const [map, setMap] = useState(false);
  const [query, setQuery] = useState(initialQuery);
  const [location, setLocation] = useState("Hyderabad");
  const [category, setCategory] = useState<DiscoveryCategory | undefined>(
    initialCategory,
  );
  const [applied, setApplied] = useState<AppliedSearch>({
    query: initialQuery.trim(),
    category: initialCategory,
    location: "Hyderabad",
  });
  const [results, setResults] = useState<PlaceSummary[]>([]);
  const [meta, setMeta] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(
    Boolean(initialQuery.trim() || initialCategory),
  );
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const runSearch = useCallback(
    async (state: AppliedSearch) => {
      if (!state.query && !state.category) {
        requestId.current += 1;
        setResults([]);
        setMeta(null);
        setError(null);
        setLoading(false);
        return;
      }
      const current = ++requestId.current;
      setLoading(true);
      setError(null);
      try {
        const token = await getAccessToken();
        if (!token) {
          throw new Error("Your session has ended. Sign in again.");
        }
        const params = new URLSearchParams();
        if (state.query) params.set("q", state.query);
        if (state.category) params.set("category", state.category);
        if (state.location.trim())
          params.set("location", state.location.trim());
        const data = await apiFetch<SearchResponse>(
          `/api/v1/places/search?${params.toString()}`,
          { token },
        );
        if (current !== requestId.current) return;
        setResults(data.results);
        setMeta(data);
      } catch (caught) {
        if (current !== requestId.current) return;
        setError(getPlaceErrorMessage(caught));
        setResults([]);
        setMeta(null);
      } finally {
        if (current === requestId.current) setLoading(false);
      }
    },
    [getAccessToken],
  );

  useEffect(() => {
    // Fetching on filter change syncs with the API. State updates happen after await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void runSearch(applied);
  }, [applied, runSearch]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setApplied({ query: query.trim(), category, location });
  }

  function chooseCategory(next: DiscoveryCategory | undefined) {
    setCategory(next);
    setApplied({ query: query.trim(), category: next, location });
  }

  function clearSearch() {
    setQuery("");
    setCategory(undefined);
    setApplied({ query: "", category: undefined, location });
  }

  const hasSearch = Boolean(applied.query || applied.category);
  const activeCategory = getCategory(category);

  return (
    <section aria-labelledby="place-search-heading">
      <div className="rounded-[1.8rem] border border-border bg-card/80 p-5 shadow-[0_24px_60px_-40px_rgba(60,35,15,0.4)] sm:p-6">
        <h2
          id="place-search-heading"
          className="font-display text-xl font-semibold tracking-tight"
        >
          Search places
        </h2>
        <form
          onSubmit={handleSubmit}
          className="mt-4 grid gap-4 md:grid-cols-[1.4fr_1fr_auto] md:items-end"
        >
          <div>
            <Label htmlFor="place-query">Name or keyword</Label>
            <Input
              id="place-query"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Biryani, cafe, viewpoint…"
              maxLength={120}
            />
          </div>
          <div>
            <Label htmlFor="place-location">Area or city</Label>
            <Input
              id="place-location"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              placeholder="Hyderabad"
              maxLength={120}
            />
          </div>
          <Button type="submit" className="h-11">
            <Search className="size-4" aria-hidden="true" />
            Search
          </Button>
        </form>

        <div
          role="group"
          aria-label="Filter places by category"
          className="mt-5 flex flex-wrap gap-2"
        >
          <button
            type="button"
            onClick={() => chooseCategory(undefined)}
            aria-pressed={!category}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
              !category
                ? "border-ink bg-ink text-cream"
                : "border-border bg-card/70 text-muted-foreground hover:border-foreground/20 hover:text-foreground",
            )}
          >
            All categories
          </button>
          {CATEGORIES.map((item) => {
            const active = category === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => chooseCategory(item.key)}
                aria-pressed={active}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                  active
                    ? "border-ink bg-ink text-cream"
                    : "border-border bg-card/70 text-muted-foreground hover:border-foreground/20 hover:text-foreground",
                )}
              >
                <item.icon className="size-3.5" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-8">
        {!hasSearch ? null : loading ? (
          <div
            className="grid gap-5 md:grid-cols-2 xl:grid-cols-3"
            aria-label="Loading places"
          >
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <div
                key={item}
                className="rounded-[1.8rem] border border-border bg-card p-4"
              >
                <Skeleton className="h-36 w-full" />
                <Skeleton className="mt-4 h-4 w-2/3" />
                <Skeleton className="mt-2 h-3 w-1/2" />
                <Skeleton className="mt-4 h-9 w-32" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex flex-col items-center rounded-[1.6rem] border border-border bg-card/70 px-6 py-10 text-center"
          >
            <span className="grid size-12 place-items-center rounded-2xl bg-[#f8e3d6] text-[#b8431d]">
              <CircleAlert className="size-5" aria-hidden="true" />
            </span>
            <h3 className="mt-4 font-display text-xl font-semibold tracking-tight">
              Could not load places
            </h3>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
              {error}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-5"
              onClick={() => void runSearch(applied)}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Try again
            </Button>
          </div>
        ) : results.length === 0 ? (
          <EmptyState
            icon={activeCategory ? activeCategory.icon : Search}
            tone={activeCategory ? activeCategory.tone : "terracotta"}
            title="No places found"
            description="Try a different keyword, area or category."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={clearSearch}
              >
                <X className="size-3.5" aria-hidden="true" />
                Clear search
              </Button>
            }
            className="min-h-56 bg-card/60"
          />
        ) : (
          <>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold tracking-tight">
                {results.length} {results.length === 1 ? "place" : "places"}{" "}
                found
              </h2>
              {meta ? (
                <p className="text-xs text-muted-foreground">
                  {meta.is_fixture ? (
                    "Fixture data for development. Not real places."
                  ) : meta.attribution.url ? (
                    <>
                      Place data by{" "}
                      <a
                        href={meta.attribution.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold underline decoration-border underline-offset-2 hover:text-foreground"
                      >
                        {meta.attribution.text}
                      </a>
                    </>
                  ) : (
                    `Place data: ${meta.attribution.text}`
                  )}
                </p>
              ) : null}
            </div>
            <Button
              className="mb-4"
              size="sm"
              variant="outline"
              onClick={() => setMap(!map)}
            >
              {map ? "Hide map" : "Show map"}
            </Button>
            {map && (
              <PinMap
                pins={results.map((p) => ({ ...p, href: placeDetailHref(p) }))}
              />
            )}
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {results.map((place) => (
                <PlaceCard
                  key={`${place.provider}:${place.provider_place_id}`}
                  place={place}
                  map={map}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
