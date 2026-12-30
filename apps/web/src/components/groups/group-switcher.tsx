"use client";

import { Check, ChevronDown, Plus, Settings, UsersRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useGroups } from "@/components/groups/group-provider";
import { ROLE_LABEL } from "@/lib/groups";
import type { Group } from "@/lib/types";
import { cn } from "@/lib/utils";

function initialOf(name: string): string {
  return name.trim().charAt(0).toUpperCase() || "C";
}

/** Group switcher for the responsive header. */
export function GroupSwitcher() {
  const { groups, activeGroup, setActiveGroup } = useGroups();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: MouseEvent) {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function chooseGroup(group: Group) {
    setActiveGroup(group.id);
    setOpen(false);
    if (pathname.startsWith("/outings")) router.push("/outings");
    if (pathname.startsWith("/groups/") && pathname !== `/groups/${group.id}`) {
      router.push(`/groups/${group.id}`);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex max-w-[41vw] sm:max-w-[12rem] items-center gap-2 rounded-full border border-border bg-card/85 px-3 py-1.5 text-xs font-semibold text-foreground shadow-sm transition-colors hover:border-foreground/20"
      >
        <span className="grid size-5 shrink-0 place-items-center rounded-full text-primary">
          <UsersRound className="size-[18px]" />
        </span>
        <span className="truncate">{activeGroup?.name ?? "No group"}</span>
        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Your groups"
          className={cn(
            "absolute top-full z-50 mt-2 rounded-2xl border border-border bg-card p-2 shadow-[0_28px_70px_-24px_rgba(40,24,10,0.55)]",
            "-right-11 sm:right-0 w-72 max-w-[calc(100vw-2.5rem)]",
          )}
        >
          <p className="px-2.5 pt-1.5 pb-2 text-[0.64rem] font-bold tracking-[0.14em] text-muted-foreground uppercase">
            Your groups · {groups.length}
          </p>
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {groups.map((group) => {
              const active = group.id === activeGroup?.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  role="menuitem"
                  onClick={() => chooseGroup(group)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors",
                    active ? "bg-muted" : "hover:bg-muted",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-lg text-xs font-bold",
                      active
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-foreground/70",
                    )}
                  >
                    {initialOf(group.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-foreground">
                      {group.name}
                    </span>
                    <span className="block text-[0.68rem] text-muted-foreground">
                      {ROLE_LABEL[group.role]} · {group.member_count}{" "}
                      {group.member_count === 1 ? "member" : "members"}
                    </span>
                  </span>
                  {active ? (
                    <Check
                      className="size-4 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
          <div className="mt-2 space-y-0.5 border-t border-border/70 pt-2">
            {activeGroup ? (
              <Link
                href={`/groups/${activeGroup.id}`}
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                <Settings
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                Group settings
              </Link>
            ) : null}
            <Link
              href="/groups/new"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-semibold text-primary transition-colors hover:bg-muted"
            >
              <Plus className="size-4" aria-hidden="true" />
              Create a group
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
