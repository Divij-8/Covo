"use client";

import { Bookmark, Check, Loader2 } from "lucide-react";
import { useState } from "react";

import useSWR, { useSWRConfig } from "swr";
import { useAuth } from "@/components/auth/auth-provider";
import { useGroups } from "@/components/groups/group-provider";
import { Button } from "@/components/ui/button";
import { apiFetch, getErrorMessage } from "@/lib/api-client";
import {
  buildSavePlaceBody,
  getPlaceErrorMessage,
  isAlreadySavedError,
  type SavePlaceTarget,
} from "@/lib/places";
import type { SavedPlaceRead } from "@/lib/types";
import { cn } from "@/lib/utils";

interface SavePlaceButtonProps {
  target: SavePlaceTarget;
  className?: string;
  size?: "sm" | "default";
}

/** Saves a place to the selected group. Already saved is treated as success. */
export function SavePlaceButton({
  target,
  className,
  size = "sm",
}: SavePlaceButtonProps) {
  const { mutate } = useSWRConfig();
  const { getAccessToken } = useAuth();
  const { activeGroup } = useGroups();
  const { data } = useSWR<SavedPlaceRead[]>(
    activeGroup ? `/api/v1/groups/${activeGroup.id}/places` : null,
    async (path: string) =>
      apiFetch<SavedPlaceRead[]>(path, { token: await getAccessToken() }),
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const saved = !!data?.some(
    (p) =>
      (p.place_id === target.place_id && !!target.place_id) ||
      (p.provider_data?.provider === target.provider &&
        p.provider_data.provider_place_id === target.provider_place_id),
  );

  async function handleSave() {
    if (!activeGroup || saving) return;
    setSaving(true);
    setMessage(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        throw new Error("Your session has ended. Sign in again.");
      }
      await apiFetch<SavedPlaceRead>(
        `/api/v1/groups/${activeGroup.id}/places`,
        {
          method: "POST",
          token,
          body: buildSavePlaceBody(target),
        },
      );

      await mutate(`/api/v1/groups/${activeGroup.id}/places`);
    } catch (caught) {
      if (isAlreadySavedError(caught)) {
        await mutate(`/api/v1/groups/${activeGroup.id}/places`);
        setMessage(`Already saved to ${activeGroup.name}.`);
      } else {
        setMessage(
          caught instanceof Error && !("code" in caught)
            ? getErrorMessage(caught)
            : getPlaceErrorMessage(caught),
        );
      }
    } finally {
      setSaving(false);
    }
  }

  if (!activeGroup) {
    return (
      <Button
        type="button"
        size={size}
        variant="outline"
        disabled
        className={className}
      >
        <Bookmark className="size-3.5" aria-hidden="true" />
        Choose a group first
      </Button>
    );
  }

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <Button
        type="button"
        size={size}
        variant={saved ? "outline" : "default"}
        onClick={() => void handleSave()}
        disabled={saving || saved}
        aria-pressed={saved}
      >
        {saving ? (
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        ) : saved ? (
          <Check className="size-3.5" aria-hidden="true" />
        ) : (
          <Bookmark className="size-3.5" aria-hidden="true" />
        )}
        {saved ? `Saved to ${activeGroup.name}` : `Save to ${activeGroup.name}`}
      </Button>
      {message ? (
        <p role="status" className="text-xs font-medium text-muted-foreground">
          {message}
        </p>
      ) : null}
    </div>
  );
}
