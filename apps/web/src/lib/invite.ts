/**
 * Accept either a full invite link (https://…/invite/<token>), a path
 * (/invite/<token>) or a raw token. Returns the token or null.
 */
export function extractInviteToken(input: string): string | null {
  const value = input.trim();
  if (!value) return null;

  let candidate = value;
  if (value.includes("/")) {
    try {
      const url = new URL(value, "http://covo.local");
      const segments = url.pathname.split("/").filter(Boolean);
      const inviteIndex = segments.indexOf("invite");
      if (inviteIndex === -1 || segments.length !== inviteIndex + 2) {
        return null;
      }
      candidate = segments[inviteIndex + 1] ?? "";
    } catch {
      return null;
    }
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(candidate);
  } catch {
    return null;
  }
  if (!/^[A-Za-z0-9_-]{16,512}$/.test(decoded)) {
    return null;
  }
  return decoded;
}
