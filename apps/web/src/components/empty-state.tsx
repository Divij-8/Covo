import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type EmptyStateTone = "terracotta" | "teal" | "sand" | "plum";

const TONE_CLASSES: Record<EmptyStateTone, string> = {
  terracotta: "bg-[#f8e3d6] text-[#b8431d]",
  teal: "bg-[#d9ebe5] text-[#15564c]",
  sand: "bg-[#f3e9c8] text-[#8a6c1b]",
  plum: "bg-[#eadcf5] text-[#6b3f9a]",
};

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  tone?: EmptyStateTone;
  className?: string;
}

/** An honest empty state: icon, clear message and an optional next step. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  tone = "terracotta",
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-[1.6rem] border border-dashed border-border bg-background/50 px-6 py-10 text-center",
        className,
      )}
    >
      <span
        className={cn(
          "mb-4 grid size-14 place-items-center rounded-2xl",
          TONE_CLASSES[tone],
        )}
      >
        <Icon className="size-6" strokeWidth={1.9} aria-hidden="true" />
      </span>
      <h3 className="font-display text-xl font-semibold tracking-tight text-foreground">
        {title}
      </h3>
      <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
        {description}
      </p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
