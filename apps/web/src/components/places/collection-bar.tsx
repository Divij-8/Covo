"use client";

import { Check, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { apiFetch } from "@/lib/api-client";
import { getPlaceErrorMessage, placeDisplayName } from "@/lib/places";
import type { SavedPlaceRead } from "@/lib/types";

interface Collection {
  id: string;
  name: string;
  place_ids: string[];
}

interface Props {
  groupId: string;
  places: SavedPlaceRead[];
  children: (visible: SavedPlaceRead[], filtered: boolean) => React.ReactNode;
}

export function CollectionBar({ groupId, places, children }: Props) {
  const { getAccessToken } = useAuth();
  const base = `/api/v1/groups/${groupId}/collections`;
  const [lists, setLists] = useState<Collection[]>([]);
  const [selected, setSelected] = useState("");
  const [mode, setMode] = useState<"new" | "rename" | "edit" | "browse">(
    "browse",
  );
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const active = lists.find((list) => list.id === selected);
  const members = new Set(active?.place_ids);
  const visible = active
    ? places.filter((p) => p.place_id && members.has(p.place_id))
    : places;

  const read = useCallback(async () => {
    const token = await getAccessToken();
    return apiFetch<Collection[]>(base, { token });
  }, [base, getAccessToken]);

  useEffect(() => {
    let current = true;
    read().then(
      (data) => {
        if (current) setLists(data);
      },
      (err) => {
        if (current) setError(getPlaceErrorMessage(err));
      },
    );
    return () => {
      current = false;
    };
  }, [read, places]);

  function choose(id: string) {
    setSelected(id);
    setMode("browse");
    setError("");
  }

  async function change(
    path: string,
    method: "POST" | "PATCH" | "DELETE",
    newName?: string,
  ) {
    setBusy(true);
    setError("");
    try {
      const token = await getAccessToken();
      const created = await apiFetch<Collection | undefined>(base + path, {
        token,
        method,
        body: newName ? { name: newName } : undefined,
      });
      if (created) {
        setSelected(created.id);
        setMode("edit");
      } else if (!path.includes("/places/")) {
        choose(method === "DELETE" ? "" : selected);
      }
      setLists(await read());
    } catch (err) {
      setError(getPlaceErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <fieldset disabled={busy} className="mb-5 min-w-0">
        <legend className="sr-only">Shared collections</legend>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={!active ? "default" : "outline"}
            aria-pressed={!active}
            onClick={() => choose("")}
          >
            All saved · {places.length}
          </Button>
          {lists.map((list) => (
            <Button
              key={list.id}
              size="sm"
              className="max-w-full"
              variant={list === active ? "default" : "outline"}
              aria-pressed={list === active}
              onClick={() => choose(list.id)}
            >
              <span className="truncate">{list.name}</span> ·{" "}
              {list.place_ids.length}
            </Button>
          ))}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setName("");
              setMode("new");
              setError("");
            }}
          >
            <Plus className="size-4" /> New collection
          </Button>
        </div>
        {mode === "new" || (mode === "rename" && active) ? (
          <form
            className="mt-4 flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (name.trim())
                void change(
                  mode === "new" ? "" : `/${selected}`,
                  mode === "new" ? "POST" : "PATCH",
                  name.trim(),
                );
            }}
          >
            <Input
              autoFocus
              required
              maxLength={60}
              aria-label="Collection name"
              className="min-w-0 flex-[1_1_16rem]"
              placeholder="Sunday breakfast spots"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <Button disabled={!name.trim()}>
              {mode === "new" ? "Create" : "Save name"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => choose(selected)}
            >
              Cancel
            </Button>
          </form>
        ) : active ? (
          <div className="mt-4 rounded-3xl border border-border bg-card/70 p-4">
            <div className="flex flex-wrap items-center gap-1">
              <Button
                size="sm"
                onClick={() => setMode(mode === "edit" ? "browse" : "edit")}
              >
                {mode === "edit" ? "Done" : "Edit places"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setName(active.name);
                  setMode("rename");
                }}
              >
                Rename
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive"
                onClick={() => {
                  if (
                    window.confirm(
                      `Delete “${active.name}” for everyone? All places will stay saved.`,
                    )
                  )
                    void change(`/${selected}`, "DELETE");
                }}
              >
                Delete collection
              </Button>
            </div>
            {mode === "edit" && places.length > 0 && (
              <div className="mt-3 max-h-72 overflow-y-auto">
                <p className="mb-2 text-sm text-muted-foreground">
                  Choose places for this collection. Changes save immediately.
                </p>
                {places.map((place) => {
                  const id = place.place_id;
                  if (!id) return null;
                  const included = members.has(id);
                  return (
                    <button
                      key={id}
                      aria-pressed={included}
                      className="flex min-h-12 w-full items-center gap-3 border-t border-border px-1 text-left text-sm font-medium hover:bg-muted"
                      onClick={() =>
                        void change(
                          `/${selected}/places/${id}`,
                          included ? "DELETE" : "POST",
                        )
                      }
                    >
                      {included ? (
                        <Check className="size-5 shrink-0 text-primary" />
                      ) : (
                        <Plus className="size-5 shrink-0 text-muted-foreground" />
                      )}
                      {placeDisplayName(place)}
                      <span className="ml-auto text-xs text-muted-foreground">
                        {place.provider_data?.area}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}
        {error && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {error}
          </p>
        )}
      </fieldset>
      {active && !visible.length && places.length ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          This collection is empty. Choose Edit places to add a group favorite.
        </p>
      ) : (
        children(visible, Boolean(active))
      )}
    </>
  );
}
