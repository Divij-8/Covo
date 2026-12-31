"use client";
import Link from "next/link";
import { useState } from "react";
import { Bookmark, Check, Heart, Map, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { EmptyState } from "@/components/empty-state";
import { useCrew, type Crew } from "@/components/outings/use-crew";
import { getCategory } from "@/lib/categories";
import { getErrorMessage } from "@/lib/api-client";
import { GooglePlace } from "./google-place";
import { ProviderPhoto, PhotoCredit } from "./provider-photo";
import { type Mark } from "@/lib/adventures";
import { placeDisplayName } from "@/lib/places";
import type { SavedPlaceRead } from "@/lib/types";
import { CollectionBar } from "./collection-bar";
import { PinMap } from "./pin-map";

function visited(crew: Crew, id: string | null) {
  return (
    crew.marks.some((m) => m.place_id === id && m.visited) ||
    crew.plans.some(
      (p) => p.state === "completed" && p.stops.some((s) => s.place_id === id),
    )
  );
}
function SavedCard({
  crew,
  place,
  filtered,
  map,
}: {
  crew: Crew;
  place: SavedPlaceRead;
  filtered: boolean;
  map: boolean;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const p = place.provider_data,
    id = place.place_id;
  const marks = crew.marks.filter((m) => m.place_id === id);
  const mine = marks.find((m) => m.user_id === crew.me);
  const photo = p?.photo_refs[0];
  async function update(data?: Partial<Mark>) {
    setBusy(true);
    setError("");
    try {
      if (data) await crew.write("/marks/" + id, "PATCH", data);
      else {
        await crew.write("/places/" + id, "DELETE");
        await crew.refresh();
      }
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="panel story-card">
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        <GooglePlace place={p} map={map}>
          <div className="story-cover overflow-hidden">
            <ProviderPhoto
              category={place.category}
              provider={p?.provider ?? ""}
              photoRef={photo}
              alt={placeDisplayName(place)}
              className="absolute inset-0 -z-2 size-full"
            />
            <Link href={"/places/" + id} className="min-w-0 flex-1">
              <span className="eyebrow">
                {getCategory(place.category)?.label}
              </span>
              <h3 className="font-display text-xl leading-tight font-semibold">
                {placeDisplayName(place)}
              </h3>
              <span className="text-xs text-muted-foreground">
                {p?.area ?? p?.address}
              </span>
            </Link>
            <button
              aria-label="Personal bookmark"
              aria-pressed={!!mine?.favorite}
              onClick={() => void update({ favorite: !mine?.favorite })}
              className="p-1 text-primary"
            >
              <Heart
                fill={mine?.favorite ? "currentColor" : "none"}
                size={20}
              />
            </button>
          </div>
        </GooglePlace>
        <PhotoCredit photoRef={photo} />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" asChild>
            <Link href={"/outings?new=plan&place=" + id}>Plan outing</Link>
          </Button>
          <Button size="sm" asChild variant="outline">
            <Link href={"/outings?new=idea&place=" + id}>Suggest & vote</Link>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={!!mine?.visited}
            onClick={() => void update({ visited: !mine?.visited })}
          >
            {mine?.visited && <Check size={15} />}
            {mine?.visited ? "I’ve been" : "Mark visited"}
          </Button>
        </div>
        {marks
          .filter((m) => m.note)
          .map((m) => (
            <p className="text-sm" key={m.user_id}>
              <strong>
                {crew.people.find((user) => user.user_id === m.user_id)
                  ?.display_name ?? "Former member"}
              </strong>{" "}
              · {m.note}
            </p>
          ))}
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void update({
              note: String(new FormData(e.currentTarget).get("note")),
            });
          }}
        >
          <Input
            key={mine?.note}
            name="note"
            aria-label="Group note"
            maxLength={500}
            defaultValue={mine?.note}
            placeholder="Add a tip for the group…"
          />
          <Button variant="outline" size="sm">
            Save note
          </Button>
        </form>
        <div className="flex items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
          <Link className="font-bold text-primary" href={"/places/" + id}>
            View details
          </Link>
          {visited(crew, id) && <span>Visited</span>}
          {p?.attribution.url ? (
            <a className="underline" href={p.attribution.url}>
              {p.attribution.text}
            </a>
          ) : (
            <span>
              {p?.attribution.is_fixture
                ? "Fixture"
                : p?.provider === "guide"
                  ? "Covo guide"
                  : p?.attribution.text}
            </span>
          )}
          {!filtered && (
            <button
              aria-label="Remove from group"
              className="p-2 hover:text-destructive"
              onClick={() => {
                if (
                  confirm(
                    "Remove this place and all its notes from your group and collections?",
                  )
                )
                  void update();
              }}
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </fieldset>
    </article>
  );
}

export function SavedPlacesSection() {
  const crew = useCrew();
  const [filter, setFilter] = useState("");
  const [map, setMap] = useState(false);
  if (!crew.group) return null;
  return (
    <section id="saved" className="mt-10 scroll-mt-24">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-3xl font-semibold tracking-tight">
          Saved in {crew.group.name}
        </h2>
        <div className="flex items-center gap-1">
          <Select
            className="w-40"
            aria-label="Filter saves"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">All places</option>
            <option value="favorite">My bookmarks</option>
            <option value="visited">Visited</option>
            <option value="new">Unvisited</option>
          </Select>
          <Button
            variant="outline"
            size="icon"
            aria-label="Toggle saved map"
            aria-pressed={map}
            onClick={() => setMap(!map)}
          >
            <Map size={17} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Refresh"
            onClick={() => void crew.refresh()}
          >
            <RotateCcw size={17} />
          </Button>
        </div>
      </div>
      {crew.error && (
        <p role="alert" className="mb-4 text-destructive">
          {getErrorMessage(crew.error)}
        </p>
      )}
      {crew.loading ? (
        <p role="status">Loading saved places…</p>
      ) : (
        <CollectionBar groupId={crew.group.id} places={crew.saved}>
          {(visible, filtered) => {
            const items = visible.filter(
              (p) =>
                !filter ||
                (filter === "favorite"
                  ? crew.marks.some(
                      (m) =>
                        m.place_id === p.place_id &&
                        m.favorite &&
                        m.user_id === crew.me,
                    )
                  : visited(crew, p.place_id) === (filter === "visited")),
            );
            if (!items.length)
              return (
                <EmptyState
                  icon={Bookmark}
                  title={
                    filter ? "No matching places" : "Save your first place"
                  }
                  description={
                    filter
                      ? "Try another filter."
                      : "Search above or bookmark a pick from Discover."
                  }
                />
              );
            return (
              <>
                {map && (
                  <PinMap
                    pins={items.flatMap((p) =>
                      p.provider_data
                        ? [
                            {
                              ...p.provider_data,
                              href: "/places/" + p.place_id,
                            },
                          ]
                        : [],
                    )}
                  />
                )}
                <div className="grid items-start gap-5 md:grid-cols-2">
                  {items.map((p) => (
                    <SavedCard
                      crew={crew}
                      key={p.place_id}
                      place={p}
                      filtered={filtered}
                      map={map}
                    />
                  ))}
                </div>
              </>
            );
          }}
        </CollectionBar>
      )}
    </section>
  );
}
