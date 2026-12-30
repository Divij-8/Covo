"use client";

import {
  ArrowRight,
  CircleAlert,
  CircleCheck,
  Eye,
  EyeOff,
  FlaskConical,
  LoaderCircle,
  MailCheck,
  Settings2,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import { EmailHelp } from "./email-help";
import type { MailKind } from "@/lib/auth-mail";
import { useAuth } from "@/components/auth/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FieldError, Input, Label } from "@/components/ui/field";
import { safeNextPath } from "@/lib/api-client";

export function SignUpForm({ next }: { next?: string }) {
  const { configured, demoEnabled, signUp } = useAuth();
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [help, setHelp] = useState<MailKind | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    displayName?: string;
    email?: string;
    password?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const submitLock = useRef(false);

  const safeNext = safeNextPath(next);

  if (demoEnabled) {
    const demoSignInHref = safeNext
      ? `/sign-in?next=${encodeURIComponent(safeNext)}`
      : "/sign-in";
    return (
      <div className="animate-rise">
        <Badge variant="outline" className="mb-4 bg-card/70">
          Local demo
        </Badge>
        <h2 className="font-display text-4xl leading-[1.05] font-semibold tracking-tight sm:text-[2.75rem]">
          Demo mode is on
        </h2>
        <p className="mt-3 text-[0.95rem] leading-relaxed text-muted-foreground">
          Supabase is not connected, so there is no real sign-up yet. Use the
          demo login to test the app with any demo email.
        </p>
        <Card className="mt-6 p-7 text-center sm:p-8">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#d9ebe5] text-[#15564c]">
            <FlaskConical className="size-6" aria-hidden="true" />
          </span>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            Add Supabase settings to{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 text-[0.78rem]">
              .env
            </code>{" "}
            later to turn on real sign-up and turn demo mode off automatically.
          </p>
          <Button asChild size="lg" className="mt-6 w-full">
            <Link href={demoSignInHref}>
              Go to demo sign-in
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </Card>
      </div>
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitLock.current) {
      return;
    }
    setError(null);
    const nextErrors: {
      displayName?: string;
      email?: string;
      password?: string;
    } = {};
    if (displayName.trim().length > 80) {
      nextErrors.displayName = "Keep your name under 80 characters.";
    }
    if (!email.trim() || !email.includes("@")) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (password.length < 6) {
      nextErrors.password = "Use a password with at least 6 characters.";
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    submitLock.current = true;
    setSubmitting(true);
    const result = await signUp(email, password, displayName, safeNext);
    if (result.error) {
      submitLock.current = false;
      setError(result.error);
      setSubmitting(false);
      return;
    }
    if (result.needsConfirmation) {
      submitLock.current = false;
      setNeedsConfirmation(true);
      setSubmitting(false);
      return;
    }
    router.replace(safeNext ?? "/onboarding");
  }

  if (help)
    return (
      <EmailHelp
        kind={help}
        email={email}
        next={safeNext}
        back={() =>
          router.push(
            safeNext
              ? "/sign-in?next=" + encodeURIComponent(safeNext)
              : "/sign-in",
          )
        }
      />
    );
  if (needsConfirmation) {
    return (
      <div className="animate-rise">
        <Card className="p-7 text-center sm:p-8">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#d9ebe5] text-[#15564c]">
            <MailCheck className="size-6" aria-hidden="true" />
          </span>
          <h2 className="mt-5 font-display text-3xl leading-tight font-semibold tracking-tight">
            Check your email
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            If this is a new account, check{" "}
            <span className="font-semibold text-foreground">
              {email.trim()}
            </span>
            . This project still requires email confirmation. Open the newest link in this browser to finish signing in automatically.
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              className="text-sm font-semibold text-primary"
              onClick={() => setHelp("confirmation")}
            >
              Resend confirmation
            </button>
            <button
              type="button"
              onClick={() => setNeedsConfirmation(false)}
              className="text-sm font-semibold text-primary underline-offset-4 hover:underline"
            >
              Use a different email
            </button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="animate-rise">
      <Badge variant="outline" className="mb-4 bg-card/70">
        Join Covo
      </Badge>
      <h2 className="font-display text-4xl leading-[1.05] font-semibold tracking-tight sm:text-[2.75rem]">
        Create your account
      </h2>
      <p className="mt-3 text-[0.95rem] leading-relaxed text-muted-foreground">
        One account, all your private groups. You can create a group or join one
        with an invite link next.
      </p>

      {!configured ? (
        <div className="mt-6 rounded-2xl border border-[#e7d6ad] bg-[#fbf5e4] p-5 text-sm text-[#5c470f]">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#f3e9c8] text-[#8a6c1b]">
              <Settings2 className="size-4" aria-hidden="true" />
            </span>
            <div>
              <p className="font-semibold">Sign-up is not configured yet</p>
              <p className="mt-1.5 leading-relaxed text-[#6b5315]">
                Add{" "}
                <code className="rounded bg-white/60 px-1.5 py-0.5 text-[0.78rem]">
                  NEXT_PUBLIC_SUPABASE_URL
                </code>{" "}
                and{" "}
                <code className="rounded bg-white/60 px-1.5 py-0.5 text-[0.78rem]">
                  NEXT_PUBLIC_SUPABASE_ANON_KEY
                </code>{" "}
                plus the backend Supabase settings to{" "}
                <code className="rounded bg-white/60 px-1.5 py-0.5 text-[0.78rem]">
                  .env
                </code>
                , then restart the app. See{" "}
                <code className="rounded bg-white/60 px-1.5 py-0.5 text-[0.78rem]">
                  docs/supabase-auth.md
                </code>
                . No account is created until Supabase is connected.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <Card className="mt-6 p-6 sm:p-7">
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div>
            <Label htmlFor="sign-up-name">
              Your name{" "}
              <span className="font-normal text-muted-foreground">
                (optional)
              </span>
            </Label>
            <Input
              id="sign-up-name"
              name="name"
              type="text"
              autoComplete="name"
              placeholder="Asha"
              maxLength={80}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              disabled={!configured || submitting}
            />
            <FieldError>{fieldErrors.displayName}</FieldError>
          </div>

          <div>
            <Label htmlFor="sign-up-email">Email</Label>
            <Input
              id="sign-up-email"
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={!configured || submitting}
              aria-invalid={Boolean(fieldErrors.email)}
            />
            <FieldError>{fieldErrors.email}</FieldError>
          </div>

          <div>
            <Label htmlFor="sign-up-password">Password</Label>
            <div className="relative">
              <Input
                id="sign-up-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="At least 6 characters"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={!configured || submitting}
                className="pr-12"
                aria-invalid={Boolean(fieldErrors.password)}
              />
              <button
                type="button"
                onClick={() => setShowPassword((current) => !current)}
                disabled={!configured}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute top-1/2 right-3 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
              >
                {showPassword ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
              </button>
            </div>
            <FieldError>{fieldErrors.password}</FieldError>
          </div>

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-[#e8c7bd] bg-[#fbeee8] px-4 py-3 text-sm text-[#7a2c14]"
            >
              <CircleAlert
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <p>{error}</p>
            </div>
          ) : null}

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={!configured || submitting}
          >
            {submitting ? (
              <>
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
                Creating your account…
              </>
            ) : (
              <>
                <UserPlus className="size-4" aria-hidden="true" />
                Create account
                <ArrowRight className="size-4" aria-hidden="true" />
              </>
            )}
          </Button>
        </form>

        <p className="mt-6 border-t border-border/70 pt-5 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link prefetch={false}
            href={
              safeNext
                ? `/sign-in?next=${encodeURIComponent(safeNext)}`
                : "/sign-in"
            }
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </p>
      </Card>

      <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <CircleCheck
          className="mt-0.5 size-3.5 shrink-0 text-[#15564c]"
          aria-hidden="true"
        />
        Your groups are private. Only members can see their places and plans.
      </p>
    </div>
  );
}
