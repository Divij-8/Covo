"use client";
import useSWR from "swr";
import { useAuth } from "@/components/auth/auth-provider";
import { useGroups } from "@/components/groups/group-provider";
import { apiFetch } from "@/lib/api-client";
import type { Plan, Mark, Preferences } from "@/lib/adventures";
import type { SavedPlaceRead, GroupMember, SearchResponse } from "@/lib/types";

export function useCrew() {
  const { getAccessToken } = useAuth();
  const { activeGroup, profile } = useGroups();
  const base = "/api/v1/groups/" + activeGroup?.id;
  async function request<T>(
    path: string,
    method: "GET" | "POST" | "PATCH" | "DELETE" = "GET",
    body?: unknown,
  ) {
    const token = await getAccessToken();
    if (!token) throw Error("Sign in again to continue.");
    return apiFetch<T>(path, { method, body, token });
  }
  const config = { refreshInterval: 30000, shouldRetryOnError: false };
  const prefs = useSWR(
    base + "/preferences",
    (u) => request<Preferences>(u),
    config,
  );
  const plans = useSWR(base + "/outings", (u) => request<Plan[]>(u), config);
  const saved = useSWR(
    base + "/places",
    (u) => request<SavedPlaceRead[]>(u),
    config,
  );
  const people = useSWR(
    base + "/members",
    (u) => request<GroupMember[]>(u),
    config,
  );
  const marks = useSWR(base + "/marks", (u) => request<Mark[]>(u), config);
  const guide = useSWR(
    "/api/v1/places/guide",
    (u) => request<SearchResponse>(u),
    { revalidateOnFocus: false },
  );
  async function write(
    path: string,
    method: "POST" | "PATCH" | "DELETE",
    body?: unknown,
  ) {
    const result = await request<
      { id?: string; place_id?: string } | undefined
    >(base + path, method, body);
    if (path.startsWith("/outings")) await plans.mutate();
    else if (path.startsWith("/marks")) await marks.mutate();
    else await saved.mutate();
    return result;
  }
  return {
    preferences: prefs.data,
    plans: plans.data ?? [],
    saved: saved.data ?? [],
    people: people.data ?? [],
    marks: marks.data ?? [],
    guide: guide.data?.results ?? [],
    liveSuggestions: guide.data?.autocomplete_enabled ?? false,
    guideError: guide.error,
    base,
    write,
    refresh: () =>
      Promise.all([
        plans.mutate(),
        people.mutate(),
        saved.mutate(),
        marks.mutate(),
        guide.mutate(),
      ]),
    me: profile?.id ?? "",
    group: activeGroup,
    loading:
      prefs.isLoading || plans.isLoading || people.isLoading || saved.isLoading,
    error: plans.error || people.error || saved.error || marks.error,
  };
}
export type Crew = ReturnType<typeof useCrew>;
