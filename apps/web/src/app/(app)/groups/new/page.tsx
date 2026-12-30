import { ArrowLeft, LockKeyhole, Plus, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { NewGroupForm } from "@/components/groups/new-group-form";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Create a group",
  description: "Start a new private Covo group.",
};

export default function NewGroupPage() {
  return (
    <div className="paper-glow -mx-5 -mt-7 min-h-[75vh] px-5 pt-7 sm:-mx-8 sm:px-8 lg:-mx-12 lg:-mt-12 lg:px-12 lg:pt-12">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to Discover
      </Link>

      <div className="mt-6 grid gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
        <div>
          <p className="text-[0.7rem] font-bold tracking-[0.18em] text-primary uppercase">
            New group
          </p>
          <h1 className="mt-2 font-display text-4xl leading-[1.05] font-semibold tracking-tight sm:text-5xl">
            Start another <span className="text-primary italic">crew</span>
          </h1>
          <p className="mt-4 max-w-md text-[0.98rem] leading-relaxed text-muted-foreground">
            A group is a private space for one set of friends. You can belong to
            as many groups as you like and switch between them any time.
          </p>

          <div className="mt-7 space-y-3">
            <div className="flex items-start gap-3 rounded-2xl border border-border bg-card/70 p-4">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#f3e9c8] text-[#8a6c1b]">
                <UsersRound className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold">You are the owner</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  You can invite friends, promote admins and manage the group.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-2xl border border-border bg-card/70 p-4">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#d9ebe5] text-[#15564c]">
                <LockKeyhole className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold">Private from the start</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Nothing is public. People join only with an invite link.
                </p>
              </div>
            </div>
          </div>
        </div>

        <Card className="p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-primary text-primary-foreground">
              <Plus className="size-5" strokeWidth={2.2} aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-2xl font-semibold tracking-tight">
                Group details
              </h2>
              <p className="text-xs text-muted-foreground">
                You can change these later in group settings.
              </p>
            </div>
          </div>
          <NewGroupForm />
        </Card>
      </div>
    </div>
  );
}
