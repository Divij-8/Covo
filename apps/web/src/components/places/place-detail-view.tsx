"use client";

import {
  ArrowLeft,
  CircleAlert,
  ExternalLink,
  MapPin,
  RefreshCw,
  RotateCcw,
  Star,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { EmptyState } from "@/components/empty-state";
import { GooglePlace } from "./google-place";
import { PinMap } from "./pin-map";
import { PlanActions } from "./plan-actions";
import { ProviderPhoto, PhotoCredit } from "@/components/places/provider-photo";
import { SavePlaceButton } from "@/components/places/save-place-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api-client";
import { getCategory } from "@/lib/categories";
import {
  formatCoordinates,
  formatRating,
  getPlaceErrorMessage,
  mapLinkUrl,
} from "@/lib/places";
import type { PlaceView } from "@/lib/types";

interface PlaceDetailViewProps {
  placeId?: string;
  provider?: string;
  providerPlaceId?: string;
}

export function PlaceDetailView({
  placeId,
  provider,
  providerPlaceId,
}: PlaceDetailViewProps) {
  const { getAccessToken } = useAuth();
  const [map, setMap] = useState(false);
  const [view, setView] = useState<PlaceView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMessage, setRefreshMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("Your session has ended. Sign in again.");
      if (placeId) {
        const data = await apiFetch<PlaceView>(`/api/v1/places/${placeId}`, {
          token,
        });
        setView(data);
      } else if (provider && providerPlaceId) {
        const params = new URLSearchParams({
          provider,
          provider_place_id: providerPlaceId,
        });
        const data = await apiFetch<PlaceView>(
          `/api/v1/places/lookup?${params.toString()}`,
          { token },
        );
        setView(data);
      } else {
        throw new Error("Place reference is missing.");
      }
    } catch (caught) {
      setError(getPlaceErrorMessage(caught));
      setView(null);
    } finally {
      setLoading(false);
    }
  }, [getAccessToken, placeId, provider, providerPlaceId]);

  useEffect(() => {
    // Fetching on route params syncs with the API. State updates happen after await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function refreshProviderData() {
    if (!view?.place_id || refreshing) return;
    setRefreshing(true);
    setRefreshMessage(null);
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("Your session has ended. Sign in again.");
      const data = await apiFetch<PlaceView>(
        `/api/v1/places/${view.place_id}/refresh`,
        { method: "POST", token },
      );
      setView(data);
      setRefreshMessage("Provider details refreshed.");
    } catch (caught) {
      setRefreshMessage(getPlaceErrorMessage(caught));
    } finally {
      setRefreshing(false);
    }
  }

  if (loading) {
    return (
      <div aria-label="Loading place">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="mt-5 h-10 w-2/3" />
        <Skeleton className="mt-3 h-4 w-1/2" />
        <div className="mt-8 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    );
  }

  if (error || !view) {
    return (
      <div>
        <Button asChild variant="outline" size="sm">
          <Link href="/places">
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Back to places
          </Link>
        </Button>
        <EmptyState
          icon={CircleAlert}
          tone="terracotta"
          title="Could not load this place"
          description={error ?? "Place not found."}
          className="mt-6 min-h-64 bg-card/60"
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void load()}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  const category = getCategory(view.category);
  const Icon = category?.icon ?? MapPin;
  const data = view.provider_data;
  const rating = formatRating(data?.rating);
  const coordinates = formatCoordinates(data?.latitude, data?.longitude);
  const mapUrl = mapLinkUrl(data?.latitude, data?.longitude);
  const location = [data?.area, data?.city].filter(Boolean).join(", ");

  return (
    <div>
      <Button asChild variant="outline" size="sm">
        <Link href="/places">
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to places
        </Link>
      </Button>

      <header className="mt-6 flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/70 px-3 py-1 text-xs font-semibold text-muted-foreground">
              <Icon className="size-3.5" aria-hidden="true" />
              {category?.label ?? view.category}
            </span>
            {data?.attribution.is_fixture ? (
              <Badge variant="outline">Fixture</Badge>
            ) : null}
            {data?.provider === "guide" ? (
              <Badge variant="outline">Covo guide</Badge>
            ) : data?.stored ? (
              <Badge variant="outline">Provider snapshot</Badge>
            ) : (
              <Badge variant="outline">Live provider view</Badge>
            )}
          </div>
          <h1 className="mt-3 font-display text-4xl leading-[1.05] font-semibold tracking-tight sm:text-5xl">
            {data?.name ?? "Place details unavailable"}
          </h1>
          {location ? (
            <p className="mt-3 flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
              <MapPin className="size-4" aria-hidden="true" />
              {location}
            </p>
          ) : null}
        </div>
        {rating && data?.attribution.is_fixture ? (
          <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-card px-4 py-2.5 text-sm font-semibold">
            <Star
              className="size-4 fill-current text-primary"
              aria-hidden="true"
            />
            {rating}
            {data?.rating_count ? (
              <span className="text-xs font-normal text-muted-foreground">
                ({data.rating_count})
              </span>
            ) : null}
          </div>
        ) : null}
      </header>

      {!data ? (
        <div className="mt-6 rounded-[1.6rem] border border-dashed border-border bg-card/70 p-5 text-sm leading-relaxed text-muted-foreground">
          Provider details are not stored for this place. The group save and
          Covo category remain. Add provider data again by saving or refreshing
          from a places search.
        </div>
      ) : null}

      <div className="mt-8 grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        <div className="space-y-5">
          <Card className="overflow-hidden p-2">
            <GooglePlace place={data} map={map}>
              {data?.photo_refs.length ? (
                <div className="grid gap-1.5 p-1.5 sm:grid-cols-2">
                  {data.photo_refs.slice(0, 4).map((ref, index) => (
                    <ProviderPhoto
                      showCaption
                      category={view.category}
                      key={`${ref}-${index}`}
                      provider={data.provider}
                      photoRef={ref}
                      alt={`Photo ${index + 1} of ${data.name}`}
                      className={`w-full rounded-[1.3rem] ${
                        index === 0 ? "h-56 sm:col-span-2" : "h-36"
                      }`}
                    />
                  ))}
                </div>
              ) : (
                <ProviderPhoto
                  showCaption
                  category={view.category}
                  provider={data?.provider ?? ""}
                  photoRef={null}
                  alt={data?.name ?? "Illustration"}
                  className="h-56 w-full"
                />
              )}
            </GooglePlace>
            <PhotoCredit photoRef={data?.photo_refs[0]} />
          </Card>

          <Card className="p-5 sm:p-6">
            <h2 className="font-display text-xl font-semibold tracking-tight">
              Location
            </h2>
            {data && coordinates ? (
              <>
                <Button
                  className="my-3"
                  variant="outline"
                  size="sm"
                  onClick={() => setMap(!map)}
                >
                  {map ? "Hide map" : "Show map"}
                </Button>
                {map && <PinMap pins={[data]} />}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="font-mono text-xs text-muted-foreground">
                    {coordinates}
                  </p>
                  {mapUrl ? (
                    <Button asChild variant="outline" size="sm">
                      <a
                        href={mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open in OpenStreetMap
                        <ExternalLink className="size-3.5" aria-hidden="true" />
                      </a>
                    </Button>
                  ) : null}
                </div>
                <p className="mt-2 text-[0.68rem] text-muted-foreground">
                  Map pins are approximate.
                </p>
              </>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">
                Coordinates are not available for this place.
              </p>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="p-5 sm:p-6">
            <h2 className="font-display text-xl font-semibold tracking-tight">
              Bring your group
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Saving adds this place to the selected private group. All group
              members can see it. Saving the same place again is safe.
            </p>
            <div className="mt-4">
              {data && <PlanActions target={data} />}
              {view.place_id || data ? (
                <SavePlaceButton
                  size="default"
                  target={{
                    place_id: view.place_id,
                    provider: data?.provider ?? provider ?? "",
                    provider_place_id:
                      data?.provider_place_id ?? providerPlaceId ?? "",
                  }}
                />
              ) : null}
            </div>
          </Card>

          {data?.provider === "wikipedia" ? (
            <a
              className="text-sm underline"
              href={"https://en.wikipedia.org/?curid=" + data.provider_place_id}
              target="_blank"
              rel="noreferrer"
            >
              Read about {data.name} on Wikipedia
            </a>
          ) : data?.provider === "guide" ? (
            <p className="text-sm text-muted-foreground">
              {data.attribution.text}. Verify the exact address and hours before
              leaving.
            </p>
          ) : (
            <Card className="p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xl font-semibold tracking-tight">
                  Provider data
                </h2>
                {data ? (
                  <Badge variant="outline">
                    {data.attribution.is_fixture
                      ? "Fixture"
                      : data.attribution.text}
                  </Badge>
                ) : null}
              </div>
              {data ? (
                <>
                  <dl className="mt-4 space-y-3 text-sm">
                    <div>
                      <dt className="text-[0.68rem] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                        Address
                      </dt>
                      <dd className="mt-0.5 text-foreground">
                        {data.address ?? "Not provided"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[0.68rem] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                        Provider place id
                      </dt>
                      <dd className="mt-0.5 font-mono text-xs break-all text-muted-foreground">
                        {data.provider_place_id}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[0.68rem] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                        Data freshness
                      </dt>
                      <dd className="mt-0.5 text-muted-foreground">
                        {data.stored && data.fetched_at
                          ? `Stored snapshot from ${new Date(data.fetched_at).toLocaleString()}`
                          : "Live from the provider. Not stored in Covo until you save."}
                      </dd>
                    </div>
                  </dl>
                  {data.attribution.is_fixture ? (
                    <p className="mt-4 rounded-2xl border border-dashed border-border bg-background/60 px-3 py-2 text-xs text-muted-foreground">
                      Covo development fixture. Not a real place or business.
                    </p>
                  ) : data.attribution.url ? (
                    <p className="mt-4 text-xs text-muted-foreground">
                      <a
                        href={data.attribution.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold underline decoration-border underline-offset-2 hover:text-foreground"
                      >
                        {data.attribution.text}
                      </a>{" "}
                      data, available under the Open Database License.
                    </p>
                  ) : null}
                  {view.place_id && data.stored ? (
                    <div className="mt-4 border-t border-border/70 pt-4">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void refreshProviderData()}
                        disabled={refreshing}
                      >
                        <RefreshCw
                          className={`size-3.5 ${refreshing ? "animate-spin" : ""}`}
                          aria-hidden="true"
                        />
                        {refreshing
                          ? "Refreshing…"
                          : "Refresh provider details"}
                      </Button>
                      {refreshMessage ? (
                        <p
                          role="status"
                          className="mt-2 text-xs text-muted-foreground"
                        >
                          {refreshMessage}
                        </p>
                      ) : null}
                      <p className="mt-2 text-[0.68rem] text-muted-foreground">
                        Refreshing replaces only the provider snapshot. Group
                        saves stay safe.
                      </p>
                    </div>
                  ) : null}
                </>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">
                  No provider-sourced fields are stored right now.
                </p>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
