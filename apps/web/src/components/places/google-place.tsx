"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import useSWR from "swr";
import { Star } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { apiFetch } from "@/lib/api-client";
import type {
  PlaceSummary,
  ProviderDetailsRead,
  SearchResponse,
} from "@/lib/types";

type GoogleResult = {
  rating: number | null;
  count: number | null;
  maps: string | null;
  attributions: { provider: string; providerUri?: string }[];
  photo: {
    url: string;
    authors: { displayName: string; uri?: string }[];
  } | null;
};

const Photo = createContext<string | undefined>(undefined);
export function useGooglePhoto() {
  return useContext(Photo);
}

function safe(url?: string | null) {
  return url?.startsWith("https://") ? url : undefined;
}

// Only request billable data for cards that enter the viewport. Keep it out of
// the shared SWR cache, provider snapshots, and OpenStreetMap views.
export function GooglePlace({
  place,
  children,
  map = false,
  inset = false,
}: {
  place?: PlaceSummary | ProviderDetailsRead | null;
  children: ReactNode;
  map?: boolean;
  inset?: boolean;
}) {
  const { getAccessToken } = useAuth();
  const { data: guide } = useSWR(
    "/api/v1/places/guide",
    async (path) =>
      apiFetch<SearchResponse>(path, { token: await getAccessToken() }),
    { revalidateOnFocus: false },
  );
  const marker = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState<{
    key: string;
    data: GoogleResult | null;
  }>();
  const eligible = place && !place.attribution.is_fixture && !map;
  const key =
    eligible && guide?.google_enabled
      ? new URLSearchParams({
          provider: place.provider,
          provider_place_id: place.provider_place_id,
        }).toString()
      : "";
  useEffect(() => {
    if (!key || !marker.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const token = await getAccessToken();
        if (!token || signal.aborted) return;
        const data = await apiFetch<GoogleResult | null>(
          "/api/v1/places/google?" + key,
          { token, signal },
        );
        if (!signal.aborted) setResult({ key, data });
      } catch {
        if (!signal.aborted) setResult({ key, data: null });
      }
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        void load();
      }
    });
    observer.observe(marker.current);
    return () => {
      observer.disconnect();
      controller.abort();
    };
  }, [key, getAccessToken]);
  const data = key && result?.key === key ? result.data : null;
  if (!eligible) return <>{children}</>;
  const query = [place.name, place.area, place.city, "India"]
    .filter(Boolean)
    .join(", ");
  const href =
    safe(data?.maps) ??
    "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent(query);
  return (
    <Photo.Provider value={data?.photo?.url}>
      {children}
      <div
        ref={marker}
        className={
          "mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-5" +
          (inset ? " px-5" : "")
        }
      >
        <a
          target="_blank"
          rel="noreferrer"
          href={href}
          className="inline-flex flex-wrap items-center gap-1 hover:underline"
        >
          {data?.rating && data.count ? (
            <>
              <Star size={14} fill="currentColor" className="text-amber-400" />
              <strong>{data.rating.toFixed(1)}</strong>
              <span>({data.count.toLocaleString("en-IN")})</span> ·
            </>
          ) : (
            "Check on "
          )}
          <span className="font-medium whitespace-nowrap tracking-normal">
            Google Maps
          </span>
        </a>
        {data?.attributions.map((a, i) => (
          <a
            key={i}
            target="_blank"
            rel="noreferrer"
            href={safe(a.providerUri)}
          >
            {a.provider}
          </a>
        ))}
        {data?.photo?.authors.map((a, i) => (
          <a
            key={i}
            className="underline"
            target="_blank"
            rel="noreferrer"
            href={safe(a.uri)}
          >
            Photo by {a.displayName}
          </a>
        ))}
      </div>
    </Photo.Provider>
  );
}
