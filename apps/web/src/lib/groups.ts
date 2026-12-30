import type { InvitationStatus, MemberRole } from "@/lib/types";

export const ROLE_LABEL: Record<MemberRole, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
};

export const INVITATION_STATUS_LABEL: Record<InvitationStatus, string> = {
  pending: "Active",
  accepted: "Used",
  declined: "Declined",
  revoked: "Revoked",
  expired: "Expired",
};

export function canManageGroup(role: MemberRole | undefined): boolean {
  return role === "owner" || role === "admin";
}

export function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}
