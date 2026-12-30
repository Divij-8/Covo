import { ArrowRight, Sparkles } from "lucide-react";
import Link from "next/link";

import { CATEGORIES } from "@/lib/categories";

/** Hero on the Discover page: the central "What's the plan?" question. */
export function DiscoverHero() {
  const [eat, ride, explore] = CATEGORIES;

  return (
    <section className="relative isolate overflow-hidden rounded-[2.2rem] border border-[#2c231b] bg-[#1f1913] px-6 py-10 text-cream shadow-[0_40px_80px_-45px_rgba(31,25,19,0.8)] sm:px-10 sm:py-14 lg:px-14 lg:py-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 -left-20 size-[26rem] rounded-full bg-[#d4572a]/35 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -bottom-32 size-[24rem] rounded-full bg-[#e9c478]/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="dot-grid pointer-events-none absolute inset-0 opacity-20 [mask-image:radial-gradient(70%_70%_at_60%_40%,black,transparent)]"
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 900 380"
        fill="none"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-60"
        preserveAspectRatio="xMidYMid slice"
      >
        <path
          d="M-20 300 C 160 250, 220 120, 420 150 S 660 290, 940 90"
          stroke="url(#route-gradient)"
          strokeWidth="2"
          strokeDasharray="2 12"
          strokeLinecap="round"
        />
        <circle cx="420" cy="150" r="9" fill="#f5a273" />
        <circle cx="420" cy="150" r="20" stroke="#f5a273" strokeOpacity="0.4" />
        <defs>
          <linearGradient id="route-gradient" x1="0" y1="0" x2="900" y2="0">
            <stop stopColor="#f5a273" stopOpacity="0" />
            <stop offset="0.5" stopColor="#f5a273" stopOpacity="0.7" />
            <stop offset="1" stopColor="#f5a273" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      <div className="relative grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="animate-rise">
          <span className="inline-flex items-center gap-2 rounded-full border border-cream/15 bg-cream/[0.07] px-3.5 py-1.5 text-[0.72rem] font-semibold tracking-wide text-cream/80">
            <Sparkles className="size-3.5 text-[#f5a273]" aria-hidden="true" />
            For your crew in Hyderabad
          </span>
          <h1 className="mt-5 font-display text-[2.9rem] leading-[0.98] font-semibold tracking-tight text-cream sm:text-6xl xl:text-[4.6rem]">
            What&apos;s the{" "}
            <span className="relative inline-block text-[#f5a273] italic">
              plan?
              <svg
                aria-hidden="true"
                viewBox="0 0 200 16"
                className="absolute -bottom-2 left-0 h-3 w-full"
                preserveAspectRatio="none"
              >
                <path
                  d="M3 11 C 50 3, 140 4, 197 9"
                  fill="none"
                  stroke="#f5a273"
                  strokeWidth="4"
                  strokeLinecap="round"
                  opacity="0.65"
                />
              </svg>
            </span>
          </h1>
          <p className="mt-6 max-w-md text-[1.02rem] leading-relaxed text-cream/65">
            Find a café, pick a ride, save the spots you love — and get your
            whole group to agree on one plan.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/places"
              className="inline-flex h-12 items-center gap-2 rounded-full bg-[#f5a273] px-6 text-sm font-semibold text-[#2a1408] shadow-[0_16px_34px_-16px_rgba(245,162,115,0.8)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#f7b388]"
            >
              Explore places
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="#categories"
              className="inline-flex h-12 items-center rounded-full border border-cream/20 px-6 text-sm font-semibold text-cream/85 transition-colors duration-200 hover:border-cream/40 hover:bg-cream/[0.06]"
            >
              Pick a vibe
            </Link>
          </div>
        </div>

        {/* Stacked category cards: a visual preview of the four vibes */}
        {eat && ride && explore ? (
          <div
            aria-hidden="true"
            className="relative hidden h-80 sm:block lg:h-[22rem]"
          >
            <div className="absolute top-6 left-2 w-48 -rotate-6 animate-float lg:w-56">
              <div
                className={`rounded-[1.6rem] bg-gradient-to-br p-4 shadow-[0_28px_50px_-24px_rgba(0,0,0,0.7)] ${eat.theme.surface}`}
              >
                <span
                  className={`grid size-10 place-items-center rounded-xl ${eat.theme.chip}`}
                >
                  <eat.icon className="size-5" />
                </span>
                <p
                  className={`mt-8 font-display text-xl font-semibold ${eat.theme.ink}`}
                >
                  {eat.label}
                </p>
                <p className={`text-[0.7rem] ${eat.theme.ink} opacity-70`}>
                  {eat.description}
                </p>
              </div>
            </div>

            <div className="absolute top-0 right-0 w-44 rotate-6 animate-float-slow lg:w-52">
              <div
                className={`rounded-[1.6rem] bg-gradient-to-br p-4 shadow-[0_28px_50px_-24px_rgba(0,0,0,0.7)] ${ride.theme.surface}`}
              >
                <span
                  className={`grid size-10 place-items-center rounded-xl ${ride.theme.chip}`}
                >
                  <ride.icon className="size-5" />
                </span>
                <p
                  className={`mt-10 font-display text-xl font-semibold ${ride.theme.ink}`}
                >
                  {ride.label}
                </p>
                <p className={`text-[0.7rem] ${ride.theme.ink} opacity-70`}>
                  {ride.description}
                </p>
              </div>
            </div>

            <div className="absolute right-10 bottom-0 w-48 rotate-2 animate-rise-later lg:right-6 lg:w-52">
              <div
                className={`rounded-[1.6rem] bg-gradient-to-br p-4 shadow-[0_28px_50px_-24px_rgba(0,0,0,0.7)] ${explore.theme.surface}`}
              >
                <span
                  className={`grid size-10 place-items-center rounded-xl ${explore.theme.chip}`}
                >
                  <explore.icon className="size-5" />
                </span>
                <p
                  className={`mt-8 font-display text-xl font-semibold ${explore.theme.ink}`}
                >
                  {explore.label}
                </p>
                <p className={`text-[0.7rem] ${explore.theme.ink} opacity-70`}>
                  {explore.description}
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
