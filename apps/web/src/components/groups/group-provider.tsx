"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { readStoredGroupId, rememberActiveGroup } from "@/lib/active-group";
import { apiFetch, getErrorMessage } from "@/lib/api-client";
import type { Group, UserProfile } from "@/lib/types";

interface GroupsContextValue {
  profile: UserProfile | null;
  groups: Group[];
  loading: boolean;
  error: string | null;
  activeGroup: Group | null;
  setActiveGroup: (groupId: string) => void;
  refresh: () => Promise<void>;
}

const GroupsContext = createContext<GroupsContextValue | null>(null);

export function GroupProvider({ children }: { children: ReactNode }) {
  const { getAccessToken, user } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const currentRequest = ++requestId.current;
    try {
      const token = await getAccessToken();
      if (!token) {
        throw new Error("Your session has ended. Sign in again.");
      }
      const [profileData, groupData] = await Promise.all([
        apiFetch<UserProfile>("/api/v1/me", { token }),
        apiFetch<Group[]>("/api/v1/groups", { token }),
      ]);
      if (currentRequest !== requestId.current) return;

      setError(null);
      setProfile(profileData);
      setGroups(groupData);
      setActiveGroupId((previous) => {
        const candidates = [previous, readStoredGroupId()];
        const valid = candidates.find(
          (candidate) => candidate && groupData.some((group) => group.id === candidate),
        );
        const next = valid ?? groupData[0]?.id ?? null;
        if (next) rememberActiveGroup(next);
        return next;
      });
      setLoading(false);
    } catch (caught) {
      if (currentRequest !== requestId.current) return;
      setError(getErrorMessage(caught));
      setLoading(false);
    }
  }, [getAccessToken]);

  useEffect(() => {
    if (!user) return;
    // Fetching on mount syncs with the API. State updates happen after await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [user, refresh]);

  const setActiveGroup = useCallback((groupId: string) => {
    setActiveGroupId(groupId);
    rememberActiveGroup(groupId);
  }, []);

  const activeGroup = useMemo(
    () => groups.find((group) => group.id === activeGroupId) ?? null,
    [groups, activeGroupId],
  );

  const value = useMemo<GroupsContextValue>(
    () => ({
      profile,
      groups,
      loading,
      error,
      activeGroup,
      setActiveGroup,
      refresh,
    }),
    [profile, groups, loading, error, activeGroup, setActiveGroup, refresh],
  );

  return <GroupsContext.Provider value={value}>{children}</GroupsContext.Provider>;
}

export function useGroups(): GroupsContextValue {
  const context = useContext(GroupsContext);
  if (!context) {
    throw new Error("useGroups must be used inside GroupProvider.");
  }
  return context;
}
