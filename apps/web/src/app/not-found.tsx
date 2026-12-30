import { Compass } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";

import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Page not found",
};

export default function NotFound() {
  return (
    <div className="paper-glow mx-auto flex min-h-[65vh] max-w-lg flex-col items-center justify-center text-center">
      <span className="grid size-16 place-items-center rounded-2xl bg-[#f8e3d6] text-[#b8431d]">
        <Compass className="size-7" aria-hidden="true" />
      </span>
      <p className="mt-6 text-[0.7rem] font-bold tracking-[0.2em] text-primary uppercase">
        404
      </p>
      <h1 className="mt-2 font-display text-4xl leading-tight font-semibold tracking-tight sm:text-5xl">
        This road ends here
      </h1>
      <p className="mt-3 text-[0.95rem] leading-relaxed text-muted-foreground">
        We could not find that page. Head back and pick a new destination.
      </p>
      <Button asChild className="mt-7">
        <Link href="/">Back to Discover</Link>
      </Button>
    </div>
  );
}
