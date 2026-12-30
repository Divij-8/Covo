"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/field";
import { resolveClientAppOrigin } from "@/lib/app-origin";
import { getSupabaseConfig } from "@/lib/supabase/config";
import {
  recoveryDestination,
  requestAuthMail,
  type MailKind,
} from "@/lib/auth-mail";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function EmailHelp({
  kind,
  email,
  next,
  back,
}: {
  kind: MailKind;
  email: string;
  next?: string | null;
  back: () => void;
}) {
  const [address, setAddress] = useState(email);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);
  const reset = kind === "reset";

  function openLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = String(new FormData(event.currentTarget).get("link"));
    const destination = recoveryDestination(
      input,
      getSupabaseConfig()?.url ?? "",
      resolveClientAppOrigin(window.location.origin),
    );
    if (!destination)
      return setError(
        "Copy the full Reset password link from your newest Covo email.",
      );
    setBusy(true);
    window.location.assign(destination);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const client = getSupabaseBrowserClient();
    if (!client) return setError("Email sign-in is unavailable.");
    setBusy(true);
    const message = await requestAuthMail(
      client.auth,
      kind,
      address,
      resolveClientAppOrigin(window.location.origin),
      next,
    );
    setBusy(false);
    setError(message);
    setRequested(!message);
  }

  return (
    <div className="space-y-5">
      <h2 className="font-display text-3xl font-semibold tracking-tight">
        {requested
          ? "Check your inbox"
          : reset
            ? "Reset your password"
            : "Confirm your email"}
      </h2>
      {requested ? (
        <div role="status" className="space-y-3 text-sm leading-relaxed">
          <p>
            If <strong className="break-all">{address.trim()}</strong>{" "}
            {reset
              ? "has a Covo account, look for a password reset link."
              : "has a pending sign-up, look for a confirmation link."}
          </p>
          <p>
            Allow a few minutes and check spam. Use only the newest link, once,
            in this browser.
          </p>
          {reset && (
            <>
              <form
                onSubmit={openLink}
                className="space-y-3 rounded-3xl border border-border bg-card p-5"
              >
                <Label htmlFor="recovery-link">
                  Email opens in another browser?
                </Label>
                <p className="text-muted-foreground">
                  Copy the Reset password link without opening it, then paste it
                  here.
                </p>
                <Input
                  id="recovery-link"
                  required
                  type="password"
                  autoComplete="off"
                  name="link"
                  placeholder="Paste your reset link"
                />
                {error && (
                  <p role="alert" className="text-destructive">
                    {error}
                  </p>
                )}
                <Button type="submit" disabled={busy} className="w-full">
                  Continue to reset password
                </Button>
              </form>
              <button
                type="button"
                disabled={busy}
                className="font-semibold text-primary"
                onClick={() => {
                  setRequested(false);
                  setError(null);
                }}
              >
                Request a new link
              </button>
            </>
          )}
        </div>
      ) : (
        <form className="space-y-4" onSubmit={submit}>
          <p className="text-sm text-muted-foreground">
            {reset
              ? "Enter the email you used to create your account."
              : "Use this if you signed up but haven’t confirmed your address yet."}
          </p>
          <Label>
            Email
            <Input
              required
              type="email"
              autoComplete="email"
              className="mt-2"
              value={address}
              disabled={busy}
              onChange={(e) => setAddress(e.target.value)}
            />
          </Label>
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy
              ? "Requesting…"
              : reset
                ? "Send reset link"
                : "Send confirmation link"}
          </Button>
        </form>
      )}
      <button
        type="button"
        className="text-sm font-semibold text-primary"
        disabled={busy}
        onClick={back}
      >
        Back to sign in
      </button>
    </div>
  );
}
