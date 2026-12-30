"use client";

import { CircleAlert, LogOut, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { SessionLoading } from "@/components/auth/require-auth";
import { useGroups } from "@/components/groups/group-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/**
 * Wait for the user's groups. Users with no groups go to onboarding; load
 * errors stay visible with a retry instead of showing an empty app.
 */
export function GroupGate({ children }: { children: ReactNode }) {
  const { loading, error, groups, refresh } = useGroups();
  const { signOut } = useAuth();
  const router = useRouter();

  const needOnboarding = !loading && !error && groups.length === 0;

  useEffect(() => {
    if (needOnboarding) {
      router.replace("/onboarding");
    }
  }, [needOnboarding, router]);

  if (error) {
    return (
      <div className="paper-glow flex min-h-dvh items-center justify-center px-5 py-10">
        <Card className="w-full max-w-md p-7 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#f8e3d6] text-[#b8431d]">
            <CircleAlert className="size-5" aria-hidden="true" />
          </span>
          <h1 className="mt-4 font-display text-2xl font-semibold tracking-tight">
            Could not load your groups
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{error}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button onClick={() => void refresh()}>
              <RotateCcw className="size-4" aria-hidden="true" />
              Try again
            </Button>
            <Button
              variant="outline"
              onClick={async () => {
                await signOut();
                router.replace("/sign-in");
              }}
            >
              <LogOut className="size-4" aria-hidden="true" />
              Sign out
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (loading || needOnboarding) {
    return <SessionLoading label="Loading your groups…" />;
  }

  return <>{children}</>;
}
