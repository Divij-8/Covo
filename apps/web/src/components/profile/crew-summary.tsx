"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  Bookmark,
  CalendarDays,
  Images,
  Users,
} from "lucide-react";
import { useCrew } from "@/components/outings/use-crew";

export function CrewSummary() {
  const crew = useCrew();
  if (!crew.group) return null;
  const stats = [
    {
      href: "/places#saved",
      icon: Bookmark,
      label: "Places saved",
      total: crew.saved.length,
    },
    {
      href: "/outings",
      icon: CalendarDays,
      label: "Plans",
      total: crew.plans.filter((p) => p.state === "planned").length,
    },
    {
      href: "/outings/memories",
      icon: Images,
      label: "Memories",
      total: crew.plans.filter((p) => p.state === "completed").length,
    },
  ];
  return (
    <section className="rounded-3xl border bg-card p-6 sm:p-8">
      <p className="eyebrow mb-2">Active group</p>
      <Link
        href={"/groups/" + crew.group.id}
        className="flex items-center justify-between gap-3 font-bold text-2xl tracking-tight break-words hover:text-primary"
      >
        <span className="min-w-0">{crew.group.name}</span>
        <ArrowUpRight className="shrink-0" />
      </Link>
      <p className="mt-2 flex gap-2 items-center text-sm text-muted-foreground">
        <Users size={16} />
        {crew.group.member_count}{" "}
        {crew.group.member_count === 1 ? "member" : "members"}
      </p>
      <div className="grid grid-cols-3 gap-2 mt-7">
        {stats.map(({ href, icon: Icon, label, total }) => (
          <Link
            href={href}
            key={label}
            className="rounded-xl bg-background px-3 py-4 hover:bg-muted"
          >
            <Icon size={17} className="text-primary" />
            <strong className="text-2xl tracking-tight block mt-3">
              {crew.loading || crew.error ? "—" : total}
            </strong>
            <span className="text-xs text-muted-foreground">{label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
