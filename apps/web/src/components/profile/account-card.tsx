"use client";

import {
  Check,
  CircleAlert,
  LoaderCircle,
  LogOut,
  Pencil,
  Save,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { useGroups } from "@/components/groups/group-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { apiFetch, getErrorMessage } from "@/lib/api-client";
import type { UserProfile } from "@/lib/types";

/** Signed-in account summary and display-name editor for the Profile page. */
export function AccountCard() {
  const { user, getAccessToken, signOut } = useAuth();
  const { profile, groups, refresh } = useGroups();
  const router = useRouter();

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(profile?.display_name ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const displayName = profile?.display_name ?? user?.email ?? "Covo member";
  const initial = displayName.trim().charAt(0).toUpperCase() || "C";

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const cleaned = name.trim();
    if (!cleaned) {
      setError("Display name must not be empty.");
      return;
    }
    if (cleaned.length > 80) {
      setError("Keep your display name under 80 characters.");
      return;
    }
    setSaving(true);
    try {
      const token = await getAccessToken();
      if (!token) {
        throw new Error("Your session has ended. Sign in again.");
      }
      const updated = await apiFetch<UserProfile>("/api/v1/me", {
        method: "PATCH",
        token,
        body: { display_name: cleaned },
      });
      setEditing(false);
      setNotice("Display name updated.");
      setName(updated.display_name);
      await refresh();
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    await signOut();
    router.replace("/sign-in");
    router.refresh();
  }

  return (
    <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 text-card-foreground shadow-[0_24px_60px_-38px_rgba(60,35,15,0.4)] sm:p-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-16 size-56 rounded-full bg-primary/10 blur-3xl"
      />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
        <span className="grid size-16 shrink-0 place-items-center rounded-[1.4rem] bg-[#dac6ff] font-display text-2xl font-bold text-[#231635]">
          {initial}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-2xl font-semibold tracking-tight">
              {displayName}
            </h2>
            <Badge className="bg-[#d9ebe5] text-[#15564c]">
              {user?.isDemo ? "Demo mode" : "Signed in"}
            </Badge>
          </div>
          <p className="mt-1 truncate text-sm text-muted-foreground">
            {user?.email ?? "Covo account"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {groups.length} {groups.length === 1 ? "group" : "groups"} ·{" "}
            {user?.isDemo ? "local demo session" : "verified by Supabase Auth"}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleSignOut()}
          disabled={signingOut}
        >
          {signingOut ? (
            <LoaderCircle
              className="size-3.5 animate-spin"
              aria-hidden="true"
            />
          ) : (
            <LogOut className="size-3.5" aria-hidden="true" />
          )}
          Sign out
        </Button>
      </div>

      <div className="relative mt-6 rounded-2xl border border-border bg-background/60 p-5">
        {editing ? (
          <form onSubmit={handleSave} noValidate className="space-y-3">
            <label
              htmlFor="profile-display-name"
              className="block text-sm font-semibold"
            >
              Display name
            </label>
            <Input
              id="profile-display-name"
              name="display_name"
              type="text"
              maxLength={80}
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={saving}
              autoFocus
            />
            {error ? (
              <p className="flex items-center gap-1.5 text-xs font-medium text-destructive">
                <CircleAlert className="size-3.5" aria-hidden="true" />
                {error}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? (
                  <LoaderCircle
                    className="size-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Save className="size-3.5" aria-hidden="true" />
                )}
                Save name
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setEditing(false);
                  setName(profile?.display_name ?? "");
                  setError(null);
                }}
                disabled={saving}
              >
                <X className="size-3.5" aria-hidden="true" />
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">Display name</p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {profile?.display_name ?? "Covo member"}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setName(profile?.display_name ?? "");
                setEditing(true);
                setNotice(null);
              }}
            >
              <Pencil className="size-3.5" aria-hidden="true" />
              Edit name
            </Button>
          </div>
        )}
        {notice ? (
          <p
            role="status"
            className="mt-3 flex items-center gap-1.5 text-xs font-medium text-primary"
          >
            <Check className="size-3.5" aria-hidden="true" />
            {notice}
          </p>
        ) : null}
      </div>

      <p className="relative mt-5 text-xs leading-relaxed text-muted-foreground">
        Your groups are private. Only members can see your shared places, plans
        and memories.
      </p>
    </div>
  );
}
