const ACTIVE_GROUP_KEY = "covo:active-group";

export function readStoredGroupId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(ACTIVE_GROUP_KEY);
  } catch {
    return null;
  }
}

export function rememberActiveGroup(groupId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ACTIVE_GROUP_KEY, groupId);
  } catch {
    // Storage can be blocked (private mode). The active group still works in memory.
  }
}
