"use client";

import { ArrowRight, Bookmark, CalendarDays } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { useGroups } from "@/components/groups/group-provider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { apiFetch } from "@/lib/api-client";
import { getPlaceErrorMessage } from "@/lib/places";
import type { SavedPlaceRead } from "@/lib/types";

/** Saved places and upcoming outings panels for the Discover page. */
export function GroupPanels() {
  const { getAccessToken } = useAuth();
  const { activeGroup } = useGroups();
  const groupId = activeGroup?.id ?? null;
  const [saved, setSaved] = useState<SavedPlaceRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!groupId) return;
    setLoading(true);
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("Your session has ended. Sign in again.");
      const data = await apiFetch<SavedPlaceRead[]>(
        `/api/v1/groups/${groupId}/places`,
        { token },
      );
      setSaved(data);
    } catch (caught) {
      setError(getPlaceErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [getAccessToken, groupId]);

  useEffect(() => {
    // Fetching on group change syncs with the API. State updates happen after await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <Card className="flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-border/70 px-6 py-5">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-2xl bg-[#f8e3d6] text-[#b8431d]">
              <Bookmark className="size-[1.1rem]" strokeWidth={2} aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-xl leading-tight font-semibold tracking-tight">
                Group&apos;s saved places
              </h2>
              <p className="text-xs text-muted-foreground">Shared with your crew</p>
            </div>
          </div>
          <Badge variant="outline">{loading ? "…" : `${saved.length} saved`}</Badge>
        </div>
        {loading ? (
          <div className="flex flex-1 items-center justify-center px-6 py-10">
            <p className="text-sm text-muted-foreground">Loading saved places…</p>
          </div>
        ) : error ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => void load()}
            >
              Try again
            </Button>
          </div>
        ) : saved.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
            <div className="dot-grid grid size-20 place-items-center rounded-[1.5rem] border border-dashed border-border bg-background/60 text-primary">
              <Bookmark className="size-6" strokeWidth={1.8} aria-hidden="true" />
            </div>
            <p className="mt-4 font-display text-xl font-semibold tracking-tight">
              Nothing saved yet
            </p>
            <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-muted-foreground">
              When someone in the group saves a place, it appears here for
              everyone to see.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-5">
              <Link href="/places">
                Browse places
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        ) : (
          <div className="flex flex-1 flex-col px-6 py-5">
            <ul className="space-y-2.5">
              {saved.slice(0, 3).map((place) => (
                <li key={place.place_id}>
                  <Link
                    href={`/places/${place.place_id}`}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-background/40 px-4 py-3 transition-colors hover:border-foreground/20 hover:bg-card"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">
                        {place.provider_data?.name ?? "Place details unavailable"}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {place.provider_data?.area ?? place.category}
                      </span>
                    </span>
                    <ArrowRight
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
            <Button asChild variant="outline" size="sm" className="mt-4 self-start">
              <Link href="/places#saved">
                Open Our Places
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        )}
      </Card>

      <Card className="flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-border/70 px-6 py-5">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-2xl bg-[#d9ebe5] text-[#15564c]">
              <CalendarDays className="size-[1.1rem]" strokeWidth={2} aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-xl leading-tight font-semibold tracking-tight">
                Upcoming outings
              </h2>
              <p className="text-xs text-muted-foreground">The next plan on the calendar</p>
            </div>
          </div>
          <Badge variant="outline">0 planned</Badge>
        </div>
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
          <div className="dot-grid grid size-20 place-items-center rounded-[1.5rem] border border-dashed border-border bg-background/60 text-[#15564c]">
            <CalendarDays className="size-6" strokeWidth={1.8} aria-hidden="true" />
          </div>
          <p className="mt-4 font-display text-xl font-semibold tracking-tight">
            No plans on the calendar
          </p>
          <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-muted-foreground">
            Create an outing to lock in a time, a budget and a route with your
            group.
          </p>
          <Button asChild variant="outline" size="sm" className="mt-5">
            <Link href="/outings">
              Open outings
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </Card>
    </div>
  );
}
