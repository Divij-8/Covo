"use client";
import Link from "next/link";
import useSWR from "swr";
import { TrendingUp } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { apiFetch } from "@/lib/api-client";
import { placeDetailHref } from "@/lib/places";
import type { SearchResponse } from "@/lib/types";
import { GooglePlace } from "../places/google-place";
import { ProviderPhoto, PhotoCredit } from "../places/provider-photo";

export function Trending({ map }: { map: boolean }) {
  const { getAccessToken } = useAuth();
  const { data } = useSWR(
    "/api/v1/places/trending",
    async (path) =>
      apiFetch<SearchResponse>(path, { token: await getAccessToken() }),
    {
      refreshInterval: 3600000,
      dedupingInterval: 300000,
      shouldRetryOnError: false,
    },
  );
  if (!data?.results.length) return null;
  return (
    <section className="picks mt-9" aria-labelledby="trending-heading">
      <h2
        id="trending-heading"
        className="flex items-center gap-2 font-display text-3xl font-semibold tracking-tight"
      >
        <TrendingUp className="text-primary" /> Trending around Hyderabad
      </h2>
      <p className="mb-5 mt-2 text-sm text-muted-foreground">
        Attractions with rising Wikipedia views this week compared with last
        week.
      </p>
      <div className="pick-grid">
        {data.results.slice(0, 4).map((p) => (
          <article key={p.provider_place_id} className="min-w-0">
            <GooglePlace place={p} map={map}>
              <Link href={placeDetailHref(p)} className="group block">
                <div className="pick-photo">
                  <ProviderPhoto
                    provider={p.provider}
                    photoRef={p.photo_ref}
                    category={p.category}
                    alt={p.name}
                    className="absolute inset-0 size-full transition duration-500 group-hover:scale-105"
                  />
                  <span className="pick-tag">↑ {p.weekly_growth}%</span>
                </div>
                <h3 className="mt-3 font-display text-lg leading-tight">
                  {p.name}
                </h3>
              </Link>
            </GooglePlace>
            <PhotoCredit photoRef={p.photo_ref} />
          </article>
        ))}
      </div>
    </section>
  );
}
