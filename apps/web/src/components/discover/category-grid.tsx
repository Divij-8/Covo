import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { SectionHeading } from "@/components/section-heading";
import { CATEGORIES } from "@/lib/categories";

/** Discovery categories on the Discover page. */
export function CategoryGrid() {
  return (
    <section id="categories" className="scroll-mt-8">
      <SectionHeading
        eyebrow="Start here"
        title="Pick a vibe"
        description="Six ways to answer the question. Your group decides the rest."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CATEGORIES.map((category) => {
          const Icon = category.icon;
          return (
            <Link
              key={category.key}
              href={`/places?category=${category.key}`}
              className={`group relative flex min-h-48 flex-col justify-between overflow-hidden rounded-[1.8rem] bg-gradient-to-br p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_30px_60px_-30px_rgba(60,35,15,0.5)] ${category.theme.surface} ${category.theme.ink}`}
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute -top-14 -right-10 size-44 rounded-full border transition-transform duration-500 group-hover:scale-110 ${category.theme.ring}`}
              />
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute -right-2 -bottom-16 size-36 rounded-full border ${category.theme.ring}`}
              />
              <div className="relative flex items-start justify-between">
                <span
                  className={`grid size-12 place-items-center rounded-2xl shadow-[0_12px_24px_-12px_rgba(0,0,0,0.45)] ${category.theme.chip}`}
                >
                  <Icon className="size-5" strokeWidth={2} aria-hidden="true" />
                </span>
                <span className="grid size-9 place-items-center rounded-full bg-white/30 text-current opacity-70 backdrop-blur transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100">
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </span>
              </div>
              <div className="relative">
                <h3 className="font-display text-[1.65rem] leading-tight font-semibold tracking-tight">
                  {category.label}
                </h3>
                <p className="mt-1 text-sm leading-relaxed opacity-75">
                  {category.description}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
