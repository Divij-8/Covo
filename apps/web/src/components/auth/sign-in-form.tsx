"use client";

import {
  ArrowRight,
  CircleAlert,
  CircleCheck,
  Eye,
  EyeOff,
  FlaskConical,
  KeyRound,
  LoaderCircle,
  Settings2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { EmailHelp } from "./email-help";
import { useAuth } from "@/components/auth/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FieldError, Input, Label } from "@/components/ui/field";
import { safeNextPath } from "@/lib/api-client";
import {
  getAuthCallbackMessage,
  parseAuthCallbackHash,
  type AuthCallbackErrorInfo,
} from "@/lib/auth-errors";

interface SignInFormProps {
  next?: string;
  callbackError?: string;
  callbackErrorCode?: string;
  callbackErrorDescription?: string;
}

export function SignInForm({
  next,
  callbackError,
  callbackErrorCode,
  callbackErrorDescription,
}: SignInFormProps) {
  const { configured, demoEnabled, signIn, signInDemo } = useAuth();
  const router = useRouter();
  const [help, setHelp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [demoIdentity, setDemoIdentity] = useState("demo@covo.local");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
    demo?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);
  const [hashInfo, setHashInfo] = useState<AuthCallbackErrorInfo>({});

  useEffect(() => {
    let active = true;
    const parsed = parseAuthCallbackHash(window.location.hash);
    if (parsed.error || parsed.errorCode || parsed.errorDescription) {
      void Promise.resolve().then(() => {
        if (active) setHashInfo(parsed);
      });
    }
    return () => {
      active = false;
    };
  }, []);

  const safeNext = safeNextPath(next);
  const formEnabled = configured || demoEnabled;
  const callbackInfo: AuthCallbackErrorInfo = {
    error: callbackError ?? hashInfo.error,
    errorCode: callbackErrorCode ?? hashInfo.errorCode,
    errorDescription: callbackErrorDescription ?? hashInfo.errorDescription,
  };
  const callbackMessage = getAuthCallbackMessage(callbackInfo);
  const [dismissed, setDismissed] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDismissed(true);
    setError(null);

    if (demoEnabled) {
      const cleaned = demoIdentity.trim();
      if (!cleaned) {
        setFieldErrors({ demo: "Enter a demo email like demo@covo.local." });
        return;
      }
      setFieldErrors({});
      setSubmitting(true);
      const result = await signInDemo(cleaned);
      if (result.error) {
        setError(result.error);
        setSubmitting(false);
        return;
      }
      router.replace(safeNext ?? "/");
      router.refresh();
      return;
    }

    const nextErrors: { email?: string; password?: string } = {};
    if (!email.trim() || !email.includes("@")) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (!password) {
      nextErrors.password = "Enter your password.";
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    const result = await signIn(email, password);
    if (result.error) {
      setError(result.error);
      setSubmitting(false);
      return;
    }
    router.replace(safeNext ?? "/");
    router.refresh();
  }

  if (help)
    return (
      <EmailHelp
        kind="reset"
        email={email}
        next={safeNext}
        back={() => {
          setHelp(false);
          setDismissed(true);
          setError(null);
          setPassword("");
          setShowPassword(false);
        }}
      />
    );
  return (
    <div className="animate-rise">
      <Badge variant="outline" className="mb-4 bg-card/70">
        {demoEnabled ? "Local demo" : "Welcome back"}
      </Badge>
      <h2 className="font-display text-4xl leading-[1.05] font-semibold tracking-tight sm:text-[2.75rem]">
        Sign in to Covo
      </h2>
      <p className="mt-3 text-[0.95rem] leading-relaxed text-muted-foreground">
        {demoEnabled
          ? "Supabase is not connected yet. Use a local demo account to test groups, invites and settings now."
          : "Pick up where your group left off."}
      </p>

      {callbackMessage && !dismissed ? (
        <div
          role="alert"
          className="mt-6 flex items-start gap-3 rounded-2xl border border-[#e8c7bd] bg-[#fbeee8] p-4 text-sm text-[#7a2c14]"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div>
            <p>{callbackMessage}</p>
            {configured && (
              <button
                type="button"
                className="mt-2 font-semibold underline underline-offset-4"
                onClick={() => {
                  setDismissed(true);
                  setHelp(true);
                }}
              >
                Request a new reset link
              </button>
            )}
          </div>
        </div>
      ) : null}

      {demoEnabled ? (
        <div className="mt-6 rounded-2xl border border-[#bfdcd3] bg-[#eef7f4] p-5 text-sm text-[#15564c]">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#d9ebe5] text-[#15564c]">
              <FlaskConical className="size-4" aria-hidden="true" />
            </span>
            <div>
              <p className="font-semibold">Demo login is on</p>
              <p className="mt-1.5 leading-relaxed text-[#2c6a5f]">
                No password is needed. This is not a real account and it is not
                protected like Supabase Auth. Demo users are stored only in your
                local Covo database. Add Supabase settings later to turn demo
                mode off automatically.
              </p>
            </div>
          </div>
        </div>
      ) : !configured ? (
        <div className="mt-6 rounded-2xl border border-[#e7d6ad] bg-[#fbf5e4] p-5 text-sm text-[#5c470f]">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#f3e9c8] text-[#8a6c1b]">
              <Settings2 className="size-4" aria-hidden="true" />
            </span>
            <div>
              <p className="font-semibold">Sign-in is not configured yet</p>
              <p className="mt-1.5 leading-relaxed text-[#6b5315]">
                Covo uses Supabase Auth. Add these values to the root{" "}
                <code className="rounded bg-white/60 px-1.5 py-0.5 text-[0.78rem]">
                  .env
                </code>{" "}
                file and restart the app:
              </p>
              <ul className="mt-3 space-y-1.5 font-mono text-[0.76rem]">
                <li>NEXT_PUBLIC_SUPABASE_URL</li>
                <li>NEXT_PUBLIC_SUPABASE_ANON_KEY</li>
                <li>SUPABASE_URL (backend)</li>
              </ul>
              <p className="mt-3 leading-relaxed">
                Full steps are in{" "}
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
          {demoEnabled ? (
            <div>
              <Label htmlFor="sign-in-demo-identity">Demo email</Label>
              <Input
                id="sign-in-demo-identity"
                name="demo_identity"
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder="demo@covo.local"
                value={demoIdentity}
                onChange={(event) => setDemoIdentity(event.target.value)}
                disabled={submitting}
                aria-invalid={Boolean(fieldErrors.demo)}
                aria-describedby={
                  fieldErrors.demo ? "sign-in-demo-error" : undefined
                }
              />
              <div id="sign-in-demo-error">
                <FieldError>{fieldErrors.demo}</FieldError>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Use any short email-like name. Use a different name, like{" "}
                <code className="rounded bg-muted px-1.5 py-0.5 text-[0.72rem]">
                  friend@covo.local
                </code>
                , in a private window to test inviting a friend.
              </p>
            </div>
          ) : (
            <>
              <div>
                <Label htmlFor="sign-in-email">Email</Label>
                <Input
                  id="sign-in-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={!formEnabled || submitting}
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={
                    fieldErrors.email ? "sign-in-email-error" : undefined
                  }
                />
                <div id="sign-in-email-error">
                  <FieldError>{fieldErrors.email}</FieldError>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="sign-in-password">Password</Label>
                  {configured && (
                    <button
                      type="button"
                      disabled={submitting}
                      className="text-xs font-semibold text-primary hover:underline"
                      onClick={() => setHelp(true)}
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Input
                    id="sign-in-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Your password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    disabled={!formEnabled || submitting}
                    className="pr-12"
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={
                      fieldErrors.password
                        ? "sign-in-password-error"
                        : undefined
                    }
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    disabled={!formEnabled}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    className="absolute top-1/2 right-3 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <div id="sign-in-password-error">
                  <FieldError>{fieldErrors.password}</FieldError>
                </div>
              </div>
            </>
          )}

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
            disabled={!formEnabled || submitting}
          >
            {submitting ? (
              <>
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
                {demoEnabled ? "Starting demo…" : "Signing in…"}
              </>
            ) : demoEnabled ? (
              <>
                <FlaskConical className="size-4" aria-hidden="true" />
                Enter demo workspace
                <ArrowRight className="size-4" aria-hidden="true" />
              </>
            ) : (
              <>
                <KeyRound className="size-4" aria-hidden="true" />
                Sign in
                <ArrowRight className="size-4" aria-hidden="true" />
              </>
            )}
          </Button>
        </form>
        {demoEnabled ? (
          <p className="mt-6 border-t border-border/70 pt-5 text-center text-xs leading-relaxed text-muted-foreground">
            Demo mode uses the local API only. Real sign-in returns when
            Supabase settings are added to{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 text-[0.72rem]">
              .env
            </code>
            .
          </p>
        ) : (
          <p className="mt-6 border-t border-border/70 pt-5 text-center text-sm text-muted-foreground">
            New to Covo?{" "}
            <Link
              href={
                safeNext
                  ? `/sign-up?next=${encodeURIComponent(safeNext)}`
                  : "/sign-up"
              }
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              Create an account
            </Link>
          </p>
        )}
      </Card>

      <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <CircleCheck
          className="mt-0.5 size-3.5 shrink-0 text-[#15564c]"
          aria-hidden="true"
        />
        {demoEnabled
          ? "Demo sessions are clearly labelled and only work while the API runs in development/test dev-auth mode."
          : "Your places and plans stay within your private groups."}
      </p>
    </div>
  );
}
