"use client";

import { ArrowRight, CircleAlert, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { PlaceCard } from "@/components/place-card";
import { SectionHeading } from "@/components/section-heading";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api-client";
import { getPlaceErrorMessage } from "@/lib/places";
import type { PlaceSummary, SearchResponse } from "@/lib/types";

/** Live popular discoveries from the configured provider. */
export function PopularSection() {
  const { getAccessToken } = useAuth();
  const [results, setResults] = useState<PlaceSummary[]>([]);
  const [meta, setMeta] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("Your session has ended. Sign in again.");
      const data = await apiFetch<SearchResponse>(
        "/api/v1/places/search?category=food&location=Hyderabad",
        { token },
      );
      setMeta(data);
      setResults(data.results.slice(0, 3));
    } catch (caught) {
      setError(getPlaceErrorMessage(caught));
      setMeta(null);
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, [getAccessToken]);

  useEffect(() => {
    // Fetching on mount syncs with the API. State updates happen after await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return (
    <section>
      <SectionHeading
        eyebrow="Worth a look"
        title="Popular discoveries"
        description="A quick look at food spots near you in Hyderabad. Search for more in Places."
        action={
          <Button asChild variant="outline" size="sm">
            <Link href="/places?category=food">
              Browse all
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </Button>
        }
      />

      {loading ? (
        <div className="grid gap-5 md:grid-cols-3" aria-label="Loading popular places">
          {[0, 1, 2].map((item) => (
            <div key={item} className="rounded-[1.8rem] border border-border bg-card p-4">
              <Skeleton className="h-36 w-full" />
              <Skeleton className="mt-4 h-4 w-2/3" />
              <Skeleton className="mt-2 h-3 w-1/2" />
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
            Places are not connected yet
          </h3>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
            {error}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => void load()}>
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Try again
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/places">Open places</Link>
            </Button>
          </div>
        </div>
      ) : results.length === 0 ? (
        <div className="rounded-[1.6rem] border border-dashed border-border bg-card/60 px-6 py-10 text-center">
          <p className="font-display text-xl font-semibold tracking-tight">
            No popular places found right now
          </p>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
            Open Places to search by name, area or category.
          </p>
          <Button asChild variant="outline" size="sm" className="mt-5">
            <Link href="/places">Open places</Link>
          </Button>
        </div>
      ) : (
        <>
          <div className="grid gap-5 md:grid-cols-3">
            {results.map((place) => (
              <PlaceCard key={`${place.provider}:${place.provider_place_id}`} place={place} />
            ))}
          </div>
          {meta ? (
            <p className="mt-4 text-xs text-muted-foreground">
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
        </>
      )}
    </section>
  );
}
