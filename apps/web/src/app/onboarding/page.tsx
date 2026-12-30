"use client";

import {
  ArrowRight,
  CircleAlert,
  Link2,
  LogOut,
  Plus,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { SessionLoading } from "@/components/auth/require-auth";
import { CreateGroupForm } from "@/components/groups/create-group-form";
import { Logo } from "@/components/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FieldError, Input, Label } from "@/components/ui/field";
import { rememberActiveGroup } from "@/lib/active-group";
import { apiFetch, getErrorMessage } from "@/lib/api-client";
import { extractInviteToken } from "@/lib/invite";
import type { Group } from "@/lib/types";

export default function OnboardingPage() {
  const { loading, user, getAccessToken, signOut } = useAuth();
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [inviteInput, setInviteInput] = useState("");
  const [inviteError, setInviteError] = useState<string | null>(null);

  const needsAuth = !loading && !user;

  useEffect(() => {
    if (needsAuth) {
      router.replace("/sign-in?next=%2Fonboarding");
    }
  }, [needsAuth, router]);

  useEffect(() => {
    if (loading || needsAuth) return;
    let active = true;

    async function checkGroups() {
      try {
        const token = await getAccessToken();
        if (!token) {
          router.replace("/sign-in?next=%2Fonboarding");
          return;
        }
        const groups = await apiFetch<Group[]>("/api/v1/groups", { token });
        if (!active) return;
        if (groups.length > 0) {
          router.replace("/");
          return;
        }
        setChecking(false);
      } catch (caught) {
        if (!active) return;
        setCheckError(getErrorMessage(caught));
        setChecking(false);
      }
    }

    void checkGroups();
    return () => {
      active = false;
    };
  }, [loading, needsAuth, getAccessToken, router]);

  function handleJoinLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInviteError(null);
    const token = extractInviteToken(inviteInput);
    if (!token) {
      setInviteError("Paste a full Covo invite link, like https://…/invite/…");
      return;
    }
    router.push(`/invite/${encodeURIComponent(token)}`);
  }

  if (loading || needsAuth || checking) {
    return <SessionLoading label="Setting up your Covo account…" />;
  }

  if (checkError) {
    return (
      <div className="paper-glow flex min-h-dvh items-center justify-center px-5 py-10">
        <Card className="w-full max-w-md p-7 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#f8e3d6] text-[#b8431d]">
            <CircleAlert className="size-5" aria-hidden="true" />
          </span>
          <h1 className="mt-4 font-display text-2xl font-semibold tracking-tight">
            Could not check your groups
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{checkError}</p>
          <Button className="mt-6" onClick={() => window.location.reload()}>
            Try again
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="paper-glow relative min-h-dvh overflow-hidden px-5 py-6 sm:px-8 sm:py-8">
      <div className="relative mx-auto flex w-full max-w-5xl flex-col">
        <header className="flex items-center justify-between gap-3">
          <Logo />
          <Button
            variant="ghost"
            size="sm"
            onClick={async () => {
              await signOut();
              router.replace("/sign-in");
            }}
          >
            <LogOut className="size-4" aria-hidden="true" />
            Sign out
          </Button>
        </header>

        <div className="mx-auto mt-10 w-full max-w-2xl text-center sm:mt-14">
          <Badge variant="outline" className="bg-card/70">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            One last step
          </Badge>
          <h1 className="mt-4 font-display text-4xl leading-[1.02] font-semibold tracking-tight sm:text-5xl">
            Start your <span className="text-primary italic">crew</span>
          </h1>
          <p className="mx-auto mt-4 max-w-lg text-[0.98rem] leading-relaxed text-muted-foreground">
            You are signed in{user?.email ? ` as ${user.email}` : ""}. Create a
            private group for your friends, or join one if someone already sent
            you an invite link.
          </p>
        </div>

        <div className="mt-10 grid gap-5 lg:grid-cols-2">
          <Card className="relative overflow-hidden p-6 sm:p-8">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 -right-16 size-52 rounded-full bg-[#f8e3d6] blur-2xl"
            />
            <div className="relative">
              <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-[#d4572a] to-[#8a3518] text-cream shadow-[0_14px_26px_-14px_rgba(212,87,42,0.8)]">
                <Plus className="size-5" strokeWidth={2.2} aria-hidden="true" />
              </span>
              <h2 className="mt-5 font-display text-2xl font-semibold tracking-tight">
                Create a group
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                You become the owner. Invite friends with a link after the group
                is made.
              </p>
              <div className="mt-6">
                <CreateGroupForm
                  onCreated={(group) => {
                    rememberActiveGroup(group.id);
                    router.replace(`/groups/${group.id}?created=1`);
                  }}
                />
              </div>
            </div>
          </Card>

          <Card className="flex flex-col p-6 sm:p-8">
            <span className="grid size-12 place-items-center rounded-2xl bg-[#d9ebe5] text-[#15564c]">
              <UsersRound className="size-5" strokeWidth={2.2} aria-hidden="true" />
            </span>
            <h2 className="mt-5 font-display text-2xl font-semibold tracking-tight">
              Join with an invite link
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              Got a link on WhatsApp? Paste it here to see which group it is for
              before you join.
            </p>

            <form onSubmit={handleJoinLink} noValidate className="mt-6 space-y-4">
              <div>
                <Label htmlFor="invite-link">Invitation link</Label>
                <div className="relative">
                  <Link2
                    className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="invite-link"
                    name="invite"
                    type="text"
                    inputMode="url"
                    autoComplete="off"
                    placeholder="Paste your invite link"
                    value={inviteInput}
                    onChange={(event) => setInviteInput(event.target.value)}
                    className="pl-10"
                    aria-invalid={Boolean(inviteError)}
                  />
                </div>
                <FieldError>{inviteError}</FieldError>
              </div>
              <Button type="submit" size="lg" variant="outline" className="w-full">
                Open invitation
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            </form>

            <div className="mt-auto pt-7">
              <div className="flex items-start gap-3 rounded-2xl border border-border bg-background/60 p-4">
                <ShieldCheck
                  className="mt-0.5 size-4 shrink-0 text-[#15564c]"
                  aria-hidden="true"
                />
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Invite links can expire or be revoked. Only people with a valid
                  link can join a private group.
                </p>
              </div>
            </div>
          </Card>
        </div>

        <p className="mt-8 text-center text-xs text-muted-foreground">
          You can switch between groups or create another one from the app.
        </p>
      </div>
    </div>
  );
}
