"use client";

import {
  ArrowLeft,
  Check,
  CircleAlert,
  Copy,
  Crown,
  Link2,
  LoaderCircle,
  LogOut,
  MessageCircle,
  UserPlus,
  RotateCcw,
  Save,
  Share2,
  Shield,
  UserMinus,
  UserRound,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import {GroupDefaults} from "./preferences";
import { useAuth } from "@/components/auth/auth-provider";
import { useGroups } from "@/components/groups/group-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  FieldError,
  Input,
  Label,
  Select,
  Textarea,
} from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ApiError,
  apiFetch,
  getErrorMessage,
  getInvitationErrorMessage,
} from "@/lib/api-client";
import {
  INVITATION_STATUS_LABEL,
  ROLE_LABEL,
  canManageGroup,
  formatDate,
  formatDateTime,
} from "@/lib/groups";
import type {
  Group,
  GroupInvitation,
  GroupMember,
  InvitationCreated,
  InvitationStatus,
  MemberRole,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const ROLE_BADGE: Record<MemberRole, string> = {
  owner: "bg-[#f3e9c8] text-[#8a6c1b]",
  admin: "bg-[#d9ebe5] text-[#15564c]",
  member: "bg-muted text-muted-foreground",
};

const STATUS_BADGE: Record<InvitationStatus, string> = {
  pending: "bg-[#d9ebe5] text-[#15564c]",
  accepted: "bg-muted text-muted-foreground",
  declined: "bg-muted text-muted-foreground",
  revoked: "bg-[#fbeee8] text-[#7a2c14]",
  expired: "bg-[#f3e9c8] text-[#8a6c1b]",
};

const ROLE_ICON: Record<MemberRole, typeof Crown> = {
  owner: Crown,
  admin: Shield,
  member: UserRound,
};

function RoleBadge({ role }: { role: MemberRole }) {
  const Icon = ROLE_ICON[role];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[0.66rem] font-bold tracking-wide uppercase",
        ROLE_BADGE[role],
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      {ROLE_LABEL[role]}
    </span>
  );
}

function initialOf(name: string): string {
  return name.trim().charAt(0).toUpperCase() || "C";
}

export function GroupSettingsClient({ groupId, justCreated }: { groupId: string; justCreated: boolean }) {
  const { getAccessToken, user } = useAuth();
  const { profile, groups, refresh: refreshGroups, setActiveGroup } = useGroups();
  const router = useRouter();

  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [invitations, setInvitations] = useState<GroupInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; description?: string }>({});

  const [inviteRole, setInviteRole] = useState<"member" | "admin">("member");
  const [inviteHours, setInviteHours] = useState("168");
  const [createdInvite, setCreatedInvite] = useState<InvitationCreated | null>(null);
  const sharePanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (createdInvite) sharePanel.current?.scrollIntoView({ block: "nearest" });
  }, [createdInvite]);
  const [copied, setCopied] = useState(false);

  const [working, setWorking] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const token = await getAccessToken();
      if (!token) {
        throw new Error("Your session has ended. Sign in again.");
      }
      const groupData = await apiFetch<Group>(`/api/v1/groups/${groupId}`, { token });
      const [membersData, invitationsData] = await Promise.all([
        apiFetch<GroupMember[]>(`/api/v1/groups/${groupId}/members`, { token }),
        canManageGroup(groupData.role)
          ? apiFetch<GroupInvitation[]>(`/api/v1/groups/${groupId}/invitations`, { token })
          : [],
      ]);
      setLoadError(null);
      setNotFound(false);
      setGroup(groupData);
      setMembers(membersData);
      setInvitations(invitationsData);
      setName(groupData.name);
      setDescription(groupData.description ?? "");
      setActiveGroup(groupData.id);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 404) {
        setNotFound(true);
      } else {
        setLoadError(getErrorMessage(caught));
      }
    } finally {
      setLoading(false);
    }
  }, [groupId, getAccessToken, setActiveGroup]);

  useEffect(() => {
    // Load the group once per id. State updates happen after awaits.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  function retryLoad() {
    setLoading(true);
    setLoadError(null);
    void load();
  }

  async function tokenOrError(): Promise<string | null> {
    const token = await getAccessToken();
    if (!token) {
      setActionError("Your session has ended. Sign in again.");
      return null;
    }
    return token;
  }

  function beginAction(label: string) {
    setWorking(label);
    setActionError(null);
    setNotice(null);
  }

  async function handleSaveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!group || working) return;
    setFieldErrors({});
    const cleanedName = name.trim();
    const errors: { name?: string; description?: string } = {};
    if (!cleanedName) errors.name = "Group name must not be empty.";
    if (cleanedName.length > 80) errors.name = "Keep the group name under 80 characters.";
    if (description.trim().length > 500) {
      errors.description = "Keep the description under 500 characters.";
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    beginAction("settings");
    const token = await tokenOrError();
    if (!token) {
      setWorking(null);
      return;
    }
    try {
      const updated = await apiFetch<Group>(`/api/v1/groups/${groupId}`, {
        method: "PATCH",
        token,
        body: { name: cleanedName, description: description.trim() || null },
      });
      setGroup(updated);
      setName(updated.name);
      setDescription(updated.description ?? "");
      setNotice("Group details saved.");
      await refreshGroups();
    } catch (caught) {
      setActionError(getErrorMessage(caught));
    } finally {
      setWorking(null);
    }
  }

  async function handleCreateInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!group || working) return;
    beginAction("invite");
    const token = await tokenOrError();
    if (!token) {
      setWorking(null);
      return;
    }
    try {
      const created = await apiFetch<InvitationCreated>(
        `/api/v1/groups/${groupId}/invitations`,
        {
          method: "POST",
          token,
          body: { role: inviteRole, reusable: inviteRole === "member", expires_in_hours: Number(inviteHours) },
        },
      );
      setCreatedInvite(created);
      setCopied(false);
      const list = await apiFetch<GroupInvitation[]>(
        `/api/v1/groups/${groupId}/invitations`,
        { token },
      );
      setInvitations(list);
    } catch (caught) {
      setActionError(getInvitationErrorMessage(caught));
    } finally {
      setWorking(null);
    }
  }

  function buildInviteUrl(inviteToken: string): string {
    return `${window.location.origin}/invite/${encodeURIComponent(inviteToken)}`;
  }

  async function copyInviteLink() {
    if (!createdInvite || !group) return;
    try {
      await navigator.clipboard.writeText(buildInviteUrl(createdInvite.token));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setActionError("Could not copy automatically. Select the link and copy it.");
    }
  }

  function shareOnWhatsApp() {
    if (!createdInvite || !group) return;
    const url = buildInviteUrl(createdInvite.token);
    const text = `Join my Covo group "${group.name}": ${url}`;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  async function shareNative() {
    if (!createdInvite || !group) return;
    const url = buildInviteUrl(createdInvite.token);
    try {
      await navigator.share({
        title: `Join ${group.name} on Covo`,
        text: `Join my Covo group "${group.name}".`,
        url,
      });
    } catch (caught) {
      if (!(caught instanceof DOMException && caught.name === "AbortError")) {
        setActionError("Could not open the share sheet. Copy the link instead.");
      }
    }
  }

  async function handleRevoke(invitation: GroupInvitation) {
    if (!group || working) return;
    if (!window.confirm("Revoke this invitation link? Anyone holding it will not be able to join.")) {
      return;
    }
    beginAction(`revoke:${invitation.id}`);
    const token = await tokenOrError();
    if (!token) {
      setWorking(null);
      return;
    }
    try {
      const updated = await apiFetch<GroupInvitation>(
        `/api/v1/groups/${groupId}/invitations/${invitation.id}/revoke`,
        { method: "POST", token },
      );
      setInvitations((previous) =>
        previous.map((item) => (item.id === updated.id ? updated : item)),
      );
      if (createdInvite?.id === updated.id) {
        setCreatedInvite(null);
      }
      setNotice("Invitation revoked.");
    } catch (caught) {
      setActionError(getInvitationErrorMessage(caught));
    } finally {
      setWorking(null);
    }
  }

  async function handleRemove(member: GroupMember) {
    if (!group || working) return;
    if (!window.confirm(`Remove ${member.display_name} from ${group.name}?`)) {
      return;
    }
    beginAction(`remove:${member.user_id}`);
    const token = await tokenOrError();
    if (!token) {
      setWorking(null);
      return;
    }
    try {
      await apiFetch<void>(`/api/v1/groups/${groupId}/members/${member.user_id}`, {
        method: "DELETE",
        token,
      });
      setMembers((previous) => previous.filter((item) => item.user_id !== member.user_id));
      setGroup((previous) =>
        previous
          ? { ...previous, member_count: Math.max(1, previous.member_count - 1) }
          : previous,
      );
      setNotice(`${member.display_name} was removed from the group.`);
      await refreshGroups();
    } catch (caught) {
      setActionError(getErrorMessage(caught));
    } finally {
      setWorking(null);
    }
  }

  async function handleTransfer(member: GroupMember) {
    if (!group || working) return;
    if (
      !window.confirm(
        `Make ${member.display_name} the owner of ${group.name}? You will become an admin.`,
      )
    ) {
      return;
    }
    beginAction(`transfer:${member.user_id}`);
    const token = await tokenOrError();
    if (!token) {
      setWorking(null);
      return;
    }
    try {
      const updated = await apiFetch<Group>(`/api/v1/groups/${groupId}/transfer-ownership`, {
        method: "POST",
        token,
        body: { user_id: member.user_id },
      });
      setGroup(updated);
      setMembers((previous) =>
        previous.map((item) => {
          if (item.user_id === member.user_id) return { ...item, role: "owner" as const };
          if (item.user_id === profile?.id) return { ...item, role: "admin" as const };
          return item;
        }),
      );
      setNotice(`${member.display_name} is now the owner. You are now an admin.`);
      await refreshGroups();
    } catch (caught) {
      setActionError(getErrorMessage(caught));
    } finally {
      setWorking(null);
    }
  }

  async function handleLeave() {
    if (!group || working) return;
    if (!window.confirm(`Leave ${group.name}? You will need a new invite to join again.`)) {
      return;
    }
    beginAction("leave");
    const token = await tokenOrError();
    if (!token) {
      setWorking(null);
      return;
    }
    try {
      await apiFetch<void>(`/api/v1/groups/${groupId}/leave`, { method: "POST", token });
      const remaining = groups.filter((item) => item.id !== groupId);
      await refreshGroups();
      if (remaining[0]) {
        setActiveGroup(remaining[0].id);
        router.replace("/");
      } else {
        router.replace("/onboarding");
      }
      router.refresh();
    } catch (caught) {
      setActionError(getErrorMessage(caught));
      setWorking(null);
    }
  }

  if (loading) {
    return (
      <div className="paper-glow -mx-5 -mt-7 min-h-[75vh] px-5 pt-7 sm:-mx-8 sm:px-8 lg:-mx-12 lg:-mt-12 lg:px-12 lg:pt-12">
        <Skeleton className="h-5 w-32 rounded-full" />
        <Skeleton className="mt-6 h-11 w-72 max-w-full" />
        <Skeleton className="mt-4 h-5 w-96 max-w-full" />
        <div className="mt-8 grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
          <Skeleton className="h-80 rounded-3xl" />
          <Skeleton className="h-80 rounded-3xl" />
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="paper-glow -mx-5 -mt-7 flex min-h-[70vh] items-center justify-center px-5 pt-7 sm:-mx-8 sm:px-8 lg:-mx-12 lg:-mt-12 lg:px-12 lg:pt-12">
        <Card className="w-full max-w-md p-8 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#f8e3d6] text-[#b8431d]">
            <UsersRound className="size-5" aria-hidden="true" />
          </span>
          <h1 className="mt-4 font-display text-2xl font-semibold tracking-tight">
            Group not found
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            This group does not exist, or you are not a member of it. Private
            groups are invisible to people outside them.
          </p>
          <Button asChild className="mt-6">
            <Link href="/">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to Discover
            </Link>
          </Button>
        </Card>
      </div>
    );
  }

  if (loadError || !group) {
    return (
      <div className="paper-glow -mx-5 -mt-7 flex min-h-[70vh] items-center justify-center px-5 pt-7 sm:-mx-8 sm:px-8 lg:-mx-12 lg:-mt-12 lg:px-12 lg:pt-12">
        <Card className="w-full max-w-md p-8 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#f8e3d6] text-[#b8431d]">
            <CircleAlert className="size-5" aria-hidden="true" />
          </span>
          <h1 className="mt-4 font-display text-2xl font-semibold tracking-tight">
            Could not load this group
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {loadError ?? "Please try again."}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button onClick={retryLoad}>
              <RotateCcw className="size-4" aria-hidden="true" />
              Try again
            </Button>
            <Button asChild variant="outline">
              <Link href="/">Back to Discover</Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const canManage = canManageGroup(group.role);
  const isOwner = group.role === "owner";
  const isLeaving = working === "leave";
  const inviteUrl =
    createdInvite && typeof window !== "undefined"
      ? buildInviteUrl(createdInvite.token)
      : "";

  return (
    <div className="paper-glow -mx-5 -mt-7 min-h-[75vh] px-5 pt-7 sm:-mx-8 sm:px-8 lg:-mx-12 lg:-mt-12 lg:px-12 lg:pt-12">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to Discover
      </Link>

      <header className="mt-5 max-w-2xl">
        <p className="text-[0.7rem] font-bold tracking-[0.18em] text-primary uppercase">
          {justCreated ? "Group created" : "Group settings"}
        </p>
        <h1 className="mt-2 break-words font-display text-4xl leading-[1.05] font-semibold tracking-tight sm:text-5xl">
          {group.name}
        </h1>
        {group.description ? (
          <p className="mt-3 text-[0.98rem] leading-relaxed text-muted-foreground">
            {group.description}
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <RoleBadge role={group.role} />
          <Badge variant="outline">
            <UsersRound className="size-3" aria-hidden="true" />
            {group.member_count} {group.member_count === 1 ? "member" : "members"}
          </Badge>
          <Badge variant="outline">Private group</Badge>
        </div>
      </header>

      {actionError ? (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-2xl border border-[#e8c7bd] bg-[#fbeee8] px-4 py-3 text-sm text-[#7a2c14]"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{actionError}</p>
        </div>
      ) : null}

      {notice ? (
        <div
          role="status"
          className="mt-6 flex items-start gap-2.5 rounded-2xl border border-[#bfdcd3] bg-[#eef7f4] px-4 py-3 text-sm text-[#15564c]"
        >
          <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{notice}</p>
        </div>
      ) : null}

      <div className="mt-8 grid gap-5 lg:grid-cols-[1.05fr_0.95fr] lg:items-start">
        <div className="flex min-w-0 flex-col gap-5">
          {canManage ? (
            <Card className="p-6 sm:p-7">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary">
                  <Link2 className="size-[1.1rem]" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-2xl font-semibold tracking-tight">
                    Bring your friends along
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {inviteRole === "member"
                      ? "Share one link in your WhatsApp group. Anyone with it can join until it expires or you revoke it."
                      : "An admin link works once. Send it privately to someone you trust."}
                  </p>
                </div>
              </div>

              <form onSubmit={handleCreateInvite} className="mt-5 grid gap-4 grid-cols-2">
                <div>
                  <Label htmlFor="invite-role">Join as</Label>
                  <Select
                    id="invite-role"
                    value={inviteRole}
                    onChange={(event) =>
                      setInviteRole(event.target.value === "admin" ? "admin" : "member")
                    }
                    disabled={working === "invite"}
                  >
                    <option value="member">Member</option>
                    <option value="admin">Admin</option>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="invite-expiry">Link expires in</Label>
                  <Select
                    id="invite-expiry"
                    value={inviteHours}
                    onChange={(event) => setInviteHours(event.target.value)}
                    disabled={working === "invite"}
                  >
                    <option value="24">24 hours</option>
                    <option value="168">7 days</option>
                    <option value="720">30 days</option>
                  </Select>
                </div>
                <Button type="submit" disabled={!!working} className="col-span-2">
                  {working === "invite" ? (
                    <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <UserPlus className="size-4" aria-hidden="true" />
                  )}
                  {inviteRole === "member" ? "Invite friends" : "Create admin link"}
                </Button>
              </form>

              {createdInvite && inviteUrl ? (
                <div ref={sharePanel} role="status" className="mt-5 scroll-mb-28 rounded-2xl border border-primary/30 bg-primary/5 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-primary">{createdInvite.reusable ? "Reusable group link" : "Single-use link"}</p>
                    <Badge className="bg-card text-foreground">
                      {ROLE_LABEL[createdInvite.role]} · expires{" "}
                      {formatDateTime(createdInvite.expires_at)}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Share or copy this link now. It won’t be shown again after you leave.
                  </p>
                  <div className="mt-3 flex flex-col gap-2">
                    <Input
                      readOnly
                      value={inviteUrl}
                      aria-label="Invitation link"
                      onFocus={(event) => event.currentTarget.select()}
                      className="h-10 bg-background text-foreground font-mono text-xs"
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        className="w-full"
                        onClick={shareOnWhatsApp}
                      >
                        <MessageCircle className="size-3.5" aria-hidden="true" />
                        Share on WhatsApp
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => void copyInviteLink()}>
                        {copied ? (
                          <>
                            <Check className="size-3.5" aria-hidden="true" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="size-3.5" aria-hidden="true" />
                            Copy link
                          </>
                        )}
                      </Button>
                      {typeof navigator !== "undefined" && "share" in navigator ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void shareNative()}
                        >
                          <Share2 className="size-3.5" aria-hidden="true" />
                          Share
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="mt-6 border-t border-border/70 pt-5">
                <h3 className="text-sm font-semibold">Recent invitation links</h3>
                {invitations.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">
                    No invitations yet. Create a link above when you are ready to
                    invite someone.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {invitations.map((invitation) => (
                      <li
                        key={invitation.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-background/50 px-3.5 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold">
                              {ROLE_LABEL[invitation.role]} · {invitation.reusable ? "Reusable" : "Single use"}
                            </span>
                            <span
                              className={cn(
                                "inline-flex rounded-full px-2 py-0.5 text-[0.62rem] font-bold tracking-wide uppercase",
                                STATUS_BADGE[invitation.status],
                              )}
                            >
                              {INVITATION_STATUS_LABEL[invitation.status]}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Created {formatDate(invitation.created_at)} · expires{" "}
                            {formatDateTime(invitation.expires_at)}
                          </p>
                        </div>
                        {invitation.status === "pending" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void handleRevoke(invitation)}
                            disabled={working === `revoke:${invitation.id}`}
                          >
                            {working === `revoke:${invitation.id}` ? (
                              <LoaderCircle
                                className="size-3.5 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <UserMinus className="size-3.5" aria-hidden="true" />
                            )}
                            Revoke
                          </Button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          ) : null}
          <Card className="p-6 sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-semibold tracking-tight">
                  Group details
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Name and description shown to members.
                </p>
              </div>
            </div>

            {!canManage ? (
              <p className="mt-4 rounded-2xl border border-border bg-background/60 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                Only owners and admins can change group details.
              </p>
            ) : null}

            <form onSubmit={handleSaveSettings} noValidate className="mt-5 space-y-5">
              <div>
                <Label htmlFor="settings-group-name">Group name</Label>
                <Input
                  id="settings-group-name"
                  name="name"
                  type="text"
                  maxLength={80}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  disabled={!canManage || working === "settings"}
                  aria-invalid={Boolean(fieldErrors.name)}
                />
                <FieldError>{fieldErrors.name}</FieldError>
              </div>
              <div>
                <Label htmlFor="settings-group-description">
                  Description{" "}
                  <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Textarea
                  id="settings-group-description"
                  name="description"
                  maxLength={500}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  disabled={!canManage || working === "settings"}
                  aria-invalid={Boolean(fieldErrors.description)}
                />
                <div className="mt-1 flex items-center justify-between gap-3">
                  <FieldError>{fieldErrors.description}</FieldError>
                  <span className="ml-auto text-[0.7rem] text-muted-foreground">
                    {description.length}/500
                  </span>
                </div>
              </div>
              {canManage ? (
                <Button type="submit" disabled={working === "settings"}>
                  {working === "settings" ? (
                    <>
                      <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                      Saving…
                    </>
                  ) : (
                    <>
                      <Save className="size-4" aria-hidden="true" />
                      Save changes
                    </>
                  )}
                </Button>
              ) : null}
            </form>
          </Card>

          <GroupDefaults groupId={group.id} canManage={canManage}/>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <Card className="p-6 sm:p-7">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-semibold tracking-tight">
                  Members
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Everyone with access to {group.name}.
                </p>
              </div>
              <Badge variant="outline">{members.length}</Badge>
            </div>

            <ul className="mt-5 space-y-2.5">
              {members.map((member) => {
                const isSelf = member.user_id === profile?.id;
                const isPlainMember = member.role === "member";
                const showRemove =
                  canManage &&
                  !isSelf &&
                  member.role !== "owner" &&
                  (isOwner || isPlainMember);
                const showTransfer =
                  isOwner && !isSelf && member.role !== "owner";
                const busy =
                  working === `remove:${member.user_id}` ||
                  working === `transfer:${member.user_id}`;
                return (
                  <li
                    key={member.user_id}
                    className="rounded-2xl border border-border bg-background/50 p-3.5"
                  >
                    <div className="flex items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#dac6ff] to-[#cbb3ff] text-sm font-bold text-[#231635]">
                        {initialOf(member.display_name)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold">
                            {member.display_name}
                          </p>
                          {isSelf ? (
                            <Badge variant="outline" className="px-2 py-0">
                              You
                            </Badge>
                          ) : null}
                          <RoleBadge role={member.role} />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Joined {formatDate(member.joined_at)}
                        </p>

                        {showRemove || showTransfer ? (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {showTransfer ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => void handleTransfer(member)}
                                disabled={busy}
                              >
                                {working === `transfer:${member.user_id}` ? (
                                  <LoaderCircle
                                    className="size-3.5 animate-spin"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Crown className="size-3.5" aria-hidden="true" />
                                )}
                                Make owner
                              </Button>
                            ) : null}
                            {showRemove ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="text-destructive hover:bg-destructive/10"
                                onClick={() => void handleRemove(member)}
                                disabled={busy}
                              >
                                {working === `remove:${member.user_id}` ? (
                                  <LoaderCircle
                                    className="size-3.5 animate-spin"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <UserMinus className="size-3.5" aria-hidden="true" />
                                )}
                                Remove
                              </Button>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {!canManage ? (
              <p className="mt-4 rounded-2xl border border-border bg-background/60 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                Only owners and admins can invite or remove members.
              </p>
            ) : null}
            {group.role === "admin" ? (
              <p className="mt-4 rounded-2xl border border-border bg-background/60 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                Admins can invite people and remove members. Only the owner can
                remove admins or transfer ownership.
              </p>
            ) : null}
          </Card>

          <Card className="p-6">
            <h2 className="font-display text-xl font-semibold tracking-tight">
              Leave this group
            </h2>
            {isOwner ? (
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                You own this group. Make another member the owner first, then
                you can leave.
              </p>
            ) : (
              <>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Leaving removes your access to this group&apos;s places and
                  plans. You will need a new invite to come back.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-4 text-[#b42318]"
                  onClick={() => void handleLeave()}
                  disabled={isLeaving}
                >
                  {isLeaving ? (
                    <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <LogOut className="size-4" aria-hidden="true" />
                  )}
                  Leave group
                </Button>
              </>
            )}
            {!isOwner ? (
              <p className="mt-3 text-xs text-muted-foreground">
                Signed in as {user?.email ?? "Covo member"}.
              </p>
            ) : null}
          </Card>
        </div>
      </div>
    </div>
  );
}
