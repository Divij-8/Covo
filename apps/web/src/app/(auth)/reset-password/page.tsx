"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EmailHelp } from "@/components/auth/email-help";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/field";
import { friendlyAuthMessage } from "@/lib/auth-errors";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function ResetPassword() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    const password = String(data.get("password"));
    if (password !== data.get("confirm"))
      return setError("Enter the same password twice.");
    const client = getSupabaseBrowserClient();
    if (!client) return setError("Please request another reset link.");
    setBusy(true);
    try {
      const { error } = await client.auth.updateUser({ password });
      if (error) setError(friendlyAuthMessage(error));
      else setDone(true);
    } catch {
      setError(
        "Could not update your password. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p role="status">Checking your session…</p>;
  if (!user || user.isDemo)
    return (
      <div className="space-y-4">
        <p
          role="alert"
          className="rounded-2xl bg-[#fbeee8] p-4 text-sm text-[#7a2c14]"
        >
          This reset link may have expired, already been used or opened in
          another browser. Request a new link below.
        </p>
        <EmailHelp
          kind="reset"
          email=""
          back={() => router.replace("/sign-in")}
        />
      </div>
    );
  if (done)
    return (
      <div className="space-y-5">
        <h2 className="font-display text-3xl">Password updated</h2>
        <Button asChild>
          <Link href="/">Continue to Covo</Link>
        </Button>
      </div>
    );
  return (
    <form className="space-y-5" onSubmit={submit}>
      <h2 className="font-display text-3xl">Choose a new password</h2>
      <p className="break-all text-sm text-muted-foreground">{user.email}</p>
      <Label>
        New password
        <Input
          required
          minLength={8}
          type="password"
          autoComplete="new-password"
          name="password"
          placeholder="At least 8 characters"
        />
      </Label>
      <Label>
        Confirm new password
        <Input
          required
          type="password"
          autoComplete="new-password"
          name="confirm"
        />
      </Label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {busy ? "Updating…" : "Update password"}
      </Button>
    </form>
  );
}
