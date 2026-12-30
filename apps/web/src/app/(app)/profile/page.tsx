import { CrewSummary } from "@/components/profile/crew-summary";
import { CircleAlert, CircleCheck } from "lucide-react";
import type { Metadata } from "next";

import { AccountCard } from "@/components/profile/account-card";
import { Badge } from "@/components/ui/badge";

import { Card } from "@/components/ui/card";
import { getApiHealth } from "@/lib/api";

export const metadata: Metadata = {
  title: "Profile",
  description: "Your Covo profile and preview status.",
};

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const health = await getApiHealth();

  return (
    <div>
      <header className="travel-banner profile-banner">
        <p className="eyebrow mb-2">Profile</p>
        <h1 className="page-title">You and your crew</h1>
      </header>
      <div className="my-6 grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        <AccountCard />
        <CrewSummary />
      </div>
      <details className="rounded-2xl border">
        <summary className="p-5 text-sm text-muted-foreground">
          Connection details
        </summary>
        <Card className="p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold tracking-tight">
              API status
            </h2>
            {health.ok ? (
              <Badge className="bg-[#d9ebe5] text-[#15564c]">
                <CircleCheck className="size-3" aria-hidden="true" />
                Connected
              </Badge>
            ) : (
              <Badge className="bg-[#f3e9c8] text-[#8a6c1b]">
                <CircleAlert className="size-3" aria-hidden="true" />
                Offline
              </Badge>
            )}
          </div>

          {health.ok ? (
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Service</dt>
                <dd className="font-semibold">{health.data.service}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Version</dt>
                <dd className="font-semibold">{health.data.version}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Environment</dt>
                <dd className="font-semibold capitalize">
                  {health.data.environment}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
              The Covo API did not answer. Start the backend on{" "}
              <code className="rounded bg-muted px-1.5 py-0.5 text-[0.78rem]">
                http://localhost:8000
              </code>{" "}
              and reload this page.
            </p>
          )}
        </Card>
      </details>
    </div>
  );
}
