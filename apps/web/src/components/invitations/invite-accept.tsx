"use client";

import {
  ArrowRight,
  CircleAlert,
  Clock,
  LogIn,
  LoaderCircle,
  RotateCcw,
  ShieldCheck,
  UserPlus,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { SessionLoading } from "@/components/auth/require-auth";
import { Logo } from "@/components/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { rememberActiveGroup } from "@/lib/active-group";
import {
  ApiError,
  apiFetch,
  getInvitationErrorMessage,
} from "@/lib/api-client";
import { ROLE_LABEL, formatDateTime } from "@/lib/groups";
import type { Group, InvitationPreview } from "@/lib/types";

type PreviewState =
  | { kind: "loading" }
  | { kind: "ready"; preview: InvitationPreview }
  | { kind: "invalid"; message: string }
  | { kind: "error"; message: string };

function InviteFrame({ children }: { children: ReactNode }) {
  return (
    <div className="paper-glow relative min-h-dvh overflow-hidden px-5 py-6 sm:px-8 sm:py-8">
      <div className="relative mx-auto flex min-h-[calc(100dvh-3rem)] w-full max-w-xl flex-col">
        <header className="flex items-center justify-between">
          <Link href="/" aria-label="Covo home">
            <Logo />
          </Link>
          <Badge variant="outline" className="bg-card/70">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Private invitation
          </Badge>
        </header>
        <div className="flex flex-1 items-center justify-center py-10">{children}</div>
        <p className="text-center text-[0.7rem] tracking-wide text-muted-foreground/70">
          Covo · Private groups for good plans
        </p>
      </div>
    </div>
  );
}

function invalidCopy(status: InvitationPreview["status"]): string {
  switch (status) {
    case "expired":
      return "This invitation link has expired. Ask a group admin for a new link.";
    case "revoked":
      return "This invitation link was revoked by a group admin.";
    case "accepted":
      return "This invitation link has already been used.";
    case "declined":
      return "This invitation is no longer available.";
    default:
      return "This invitation link is not active any more.";
  }
}

export function InviteAccept({ token }: { token: string }) {
  const { loading: authLoading, configured, demoEnabled, user, getAccessToken } = useAuth();
  const authAvailable = configured || demoEnabled;
  const router = useRouter();
  const [state, setState] = useState<PreviewState>({ kind: "loading" });
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const loadPreview = useCallback(async () => {
    try {
      const preview = await apiFetch<InvitationPreview>(
        `/api/v1/invitations/${encodeURIComponent(token)}/preview`,
      );
      setState({ kind: "ready", preview });
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 404) {
        setState({
          kind: "invalid",
          message: "This invitation link is not valid. Check that you copied the full link.",
        });
      } else {
        setState({
          kind: "error",
          message:
            caught instanceof ApiError
              ? caught.message
              : "Covo could not load this invitation. Try again.",
        });
      }
    }
  }, [token]);

  useEffect(() => {
    // Fetch the public preview once per token. State updates happen after await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadPreview();
  }, [loadPreview]);

  function retryPreview() {
    setState({ kind: "loading" });
    setJoinError(null);
    void loadPreview();
  }

  async function handleJoin() {
    if (joining) return;
    setJoining(true);
    setJoinError(null);
    try {
      const accessToken = await getAccessToken();
      if (!accessToken) {
        setJoinError("Your session has ended. Sign in again to join.");
        setJoining(false);
        return;
      }
      const group = await apiFetch<Group>("/api/v1/invitations/accept", {
        method: "POST",
        token: accessToken,
        body: { token },
      });
      rememberActiveGroup(group.id);
      router.replace(`/groups/${group.id}`);
      router.refresh();
    } catch (caught) {
      setJoinError(getInvitationErrorMessage(caught));
      setJoining(false);
    }
  }

  if (authLoading) {
    return <SessionLoading label="Checking your session…" />;
  }

  const nextPath = `/invite/${token}`;
  const signInHref = `/sign-in?next=${encodeURIComponent(nextPath)}`;
  const signUpHref = `/sign-up?next=${encodeURIComponent(nextPath)}`;

  if (state.kind === "loading") {
    return (
      <InviteFrame>
        <div className="flex items-center gap-2.5 text-sm font-medium text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin text-primary" aria-hidden="true" />
          Checking invitation…
        </div>
      </InviteFrame>
    );
  }

  if (state.kind === "invalid" || state.kind === "error") {
    return (
      <InviteFrame>
        <Card className="w-full p-7 text-center sm:p-8">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#f8e3d6] text-[#b8431d]">
            <CircleAlert className="size-6" aria-hidden="true" />
          </span>
          <h1 className="mt-5 font-display text-3xl leading-tight font-semibold tracking-tight">
            {state.kind === "invalid" ? "Invitation not valid" : "Could not load invitation"}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {state.message}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {state.kind === "error" ? (
              <Button onClick={retryPreview}>
                <RotateCcw className="size-4" aria-hidden="true" />
                Try again
              </Button>
            ) : null}
            <Button asChild variant="outline">
              <Link href={user ? "/" : "/sign-in"}>
                {user ? "Back to Discover" : "Go to sign in"}
              </Link>
            </Button>
          </div>
        </Card>
      </InviteFrame>
    );
  }

  const { preview } = state;

  if (!preview.valid) {
    return (
      <InviteFrame>
        <Card className="w-full p-7 text-center sm:p-8">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#f3e9c8] text-[#8a6c1b]">
            <Clock className="size-6" aria-hidden="true" />
          </span>
          <Badge variant="outline" className="mt-5">
            {preview.status}
          </Badge>
          <h1 className="mt-3 font-display text-3xl leading-tight font-semibold tracking-tight">
            {preview.group_name}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {invalidCopy(preview.status)}
          </p>
          <Button asChild className="mt-6">
            <Link href={user ? "/" : "/sign-in"}>
              {user ? "Back to Discover" : "Go to sign in"}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </Card>
      </InviteFrame>
    );
  }

  return (
    <InviteFrame>
      <Card className="w-full overflow-hidden">
        <div className="relative overflow-hidden bg-[#1f1913] px-7 py-8 text-cream sm:px-9">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-12 size-56 rounded-full bg-[#d4572a]/35 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="dot-grid pointer-events-none absolute inset-0 opacity-15"
          />
          <div className="relative">
            <span className="inline-flex items-center gap-2 rounded-full border border-cream/15 bg-cream/[0.07] px-3 py-1.5 text-[0.68rem] font-semibold tracking-wide text-cream/80">
              <UserPlus className="size-3.5 text-[#f5a273]" aria-hidden="true" />
              You&apos;re invited
            </span>
            <h1 className="mt-4 font-display text-4xl leading-[1.03] font-semibold tracking-tight">
              Join <span className="text-[#f5a273] italic">{preview.group_name}</span>
            </h1>
            {preview.group_description ? (
              <p className="mt-3 max-w-md text-sm leading-relaxed text-cream/65">
                {preview.group_description}
              </p>
            ) : null}
          </div>
        </div>

        <div className="px-7 py-7 sm:px-9 sm:py-8">
          <dl className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-border bg-background/60 p-3.5">
              <dt className="flex items-center gap-1.5 text-[0.66rem] font-bold tracking-[0.12em] text-muted-foreground uppercase">
                <UsersRound className="size-3.5" aria-hidden="true" />
                Members
              </dt>
              <dd className="mt-1.5 text-sm font-semibold">
                {preview.member_count}{" "}
                {preview.member_count === 1 ? "person" : "people"}
              </dd>
            </div>
            <div className="rounded-2xl border border-border bg-background/60 p-3.5">
              <dt className="text-[0.66rem] font-bold tracking-[0.12em] text-muted-foreground uppercase">
                You&apos;ll join as
              </dt>
              <dd className="mt-1.5 text-sm font-semibold">{ROLE_LABEL[preview.role]}</dd>
            </div>
            <div className="rounded-2xl border border-border bg-background/60 p-3.5">
              <dt className="text-[0.66rem] font-bold tracking-[0.12em] text-muted-foreground uppercase">
                Link expires
              </dt>
              <dd className="mt-1.5 text-sm font-semibold">
                {formatDateTime(preview.expires_at)}
              </dd>
            </div>
          </dl>

          {preview.inviter_display_name ? (
            <p className="mt-4 text-sm text-muted-foreground">
              Invited by{" "}
              <span className="font-semibold text-foreground">
                {preview.inviter_display_name}
              </span>
              . Only members of this private group can see it.
            </p>
          ) : null}

          {joinError ? (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-2xl border border-[#e8c7bd] bg-[#fbeee8] px-4 py-3 text-sm text-[#7a2c14]"
            >
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>{joinError}</p>
            </div>
          ) : null}

          <div className="mt-6">
            {!authAvailable ? (
              <div className="rounded-2xl border border-[#e7d6ad] bg-[#fbf5e4] p-4 text-sm text-[#5c470f]">
                <p className="font-semibold">Sign-in is not configured yet</p>
                <p className="mt-1.5 leading-relaxed">
                  Ask the Covo admin to configure Supabase Auth (see{" "}
                  <code className="rounded bg-white/60 px-1.5 py-0.5 text-[0.78rem]">
                    docs/supabase-auth.md
                  </code>
                  ) before joining. You must be signed in to accept an invitation.
                </p>
              </div>
            ) : user ? (
              <div className="space-y-3">
                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  onClick={() => void handleJoin()}
                  disabled={joining}
                >
                  {joining ? (
                    <>
                      <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                      Joining…
                    </>
                  ) : (
                    <>
                      <UserPlus className="size-4" aria-hidden="true" />
                      Join {preview.group_name}
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </>
                  )}
                </Button>
                <p className="text-center text-xs text-muted-foreground">
                  Signed in as {user.email ?? "your Covo account"}.{" "}
                  {preview.reusable ? "This group link can be used by multiple friends." : "This link works once."}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <Button asChild size="lg" className="w-full">
                  <Link href={signInHref}>
                    <LogIn className="size-4" aria-hidden="true" />
                    Sign in to join
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="w-full">
                  <Link href={signUpHref}>
                    <UserPlus className="size-4" aria-hidden="true" />
                    New to Covo? Create an account
                  </Link>
                </Button>
                <p className="text-center text-xs leading-relaxed text-muted-foreground">
                  You must be signed in before you can join a private group.
                </p>
              </div>
            )}
          </div>
        </div>
      </Card>
    </InviteFrame>
  );
}
