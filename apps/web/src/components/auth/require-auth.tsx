"use client";

import { LoaderCircle } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { Logo } from "@/components/logo";

export function SessionLoading({ label }: { label?: string }) {
  return (
    <div className="paper-glow flex min-h-dvh flex-col items-center justify-center gap-5 px-6 text-center">
      <Logo />
      <div className="flex items-center gap-2.5 text-sm font-medium text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin text-primary" aria-hidden="true" />
        {label ?? "Loading your session…"}
      </div>
    </div>
  );
}

/** Client-side guard for signed-in routes. The proxy also checks the session. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { loading, user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const blocked = !loading && !user;

  useEffect(() => {
    if (!blocked) return;
    const next = pathname && pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : "";
    router.replace(`/sign-in${next}`);
  }, [blocked, pathname, router]);

  if (loading || blocked) {
    return <SessionLoading label="Checking your session…" />;
  }

  return <>{children}</>;
}
