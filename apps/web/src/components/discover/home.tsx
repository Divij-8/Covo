"use client";
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Dices,
  Map,
  MapPin,
  Utensils,
  Compass,
  Bike,
  X,
} from "lucide-react";
import Link from "next/link";
import { useState, useRef } from "react";
import { Skyline } from "./skyline";
import { useCrew } from "@/components/outings/use-crew";
import { PinMap } from "@/components/places/pin-map";
import { Button } from "@/components/ui/button";
import { Input, Select, Label } from "@/components/ui/field";
import { getCategory } from "@/lib/categories";
import { placeDetailHref } from "@/lib/places";
import { getErrorMessage } from "@/lib/api-client";
import { rankGuide, estimates } from "@/lib/adventures";
import type { PlaceSummary } from "@/lib/types";
const modes = [
  ["Let’s Eat", "Cafés & restaurants", Utensils],
  ["Let’s Ride", "Scenic routes", Bike],
  ["Let’s Explore", "Sights & activities", Compass],
  ["Surprise Me", "Pick for us", Dices],
] as const;
export function Home() {
  const crew = useCrew();
  const results = useRef<HTMLElement>(null);
  const [mode, setMode] = useState(-1);
  const [map, setMap] = useState(false);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const [pick, setPick] = useState<PlaceSummary>();
  const [area, setArea] = useState("");
  const [budget, setBudget] = useState("");
  const [minutes, setMinutes] = useState("");
  const [rolled, setRolled] = useState(false);
  const choices = rankGuide(
    crew.guide,
    crew.saved,
    crew.plans,
    -1,
    0,
    "",
    crew.preferences,
  )
    .map((item) => item.place)
    .filter((p) =>
      mode === 0
        ? ["cafes", "food"].includes(p.category)
        : mode === 1
          ? ["road", "lake", "fort", "coffee"].includes(p.provider_place_id)
          : mode === 2
            ? ["activities", "hidden_gems", "viewpoints"].includes(p.category)
            : true,
    );
  const cards = [...choices.slice(offset), ...choices.slice(0, offset)];
  const next = crew.plans
    .filter((p) => p.state === "planned")
    .sort((a, b) => String(a.start).localeCompare(String(b.start)))[0];
  function roll() {
    const options = rankGuide(
      crew.guide,
      crew.saved,
      crew.plans,
      budget === "" ? -1 : Number(budget),
      Number(minutes),
      area,
      crew.preferences,
    );
    const pool =
      options.length > 1 ? options.filter((o) => o.place !== pick) : options;
    let seed = Math.random() * pool.reduce((sum, item) => sum + item.weight, 0);
    setPick(pool.find((o) => (seed -= o.weight) <= 0)?.place);
    setRolled(true);
  }
  async function save(p: PlaceSummary) {
    setBusy(p.provider_place_id);
    setError("");
    try {
      await crew.write("/places", "POST", {
        provider: p.provider,
        provider_place_id: p.provider_place_id,
      });
    } catch (e) {
      setError(getErrorMessage(e));
      void crew.refresh();
    } finally {
      setBusy("");
    }
  }
  return (
    <div className="discover-world">
      <Skyline
        guide={crew.guide}
        liveSuggestions={crew.liveSuggestions}
        saved={crew.saved}
        save={save}
        busy={!!busy}
      />
      <div className="wrap world-body">
        <div className="mood-grid">
          {modes.map(([title, subtitle, Icon], i) => (
            <button
              key={title}
              aria-pressed={i === 3 ? undefined : i === mode}
              className={"mood mood-" + i}
              onClick={() => {
                if (i === 3) {
                  setBudget(String(crew.preferences?.budget_max ?? ""));
                  setRolled(false);
                  setPick(undefined);
                  dialog.current?.showModal();
                  return;
                }
                setMode(mode === i ? -1 : i);
                setOffset(0);
                results.current?.scrollIntoView({ block: "start" });
              }}
            >
              <Icon className="mood-icon" size={23} strokeWidth={1.8} />
              <span className="mood-copy">
                <strong>{title}</strong>
                <span>{subtitle}</span>
              </span>
              <ArrowUpRight className="mood-arrow" size={17} />
            </button>
          ))}
        </div>
        <section className="picks mt-9 scroll-mt-24 sm:mt-11" ref={results}>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-3 font-display text-[1.65rem] font-semibold tracking-[-.04em] sm:text-[2.05rem]">
              {["Food & coffee", "Rides & pit stops", "Around the city"][
                mode
              ] ?? "Picks for your crew"}
            </h2>
            <div className="flex items-center gap-2">
              {mode >= 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setMode(-1);
                    setOffset(0);
                  }}
                >
                  <X size={14} />
                  All places
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => setMap(!map)}>
                <Map size={16} />
                {map ? "Hide map" : "Map"}
              </Button>
              {!map &&
                choices.length > 4 &&
                [-1, 1].map((dir) => (
                  <Button
                    key={dir}
                    variant="outline"
                    size="icon"
                    className="hidden sm:flex"
                    aria-label={dir === 1 ? "Next places" : "Previous places"}
                    onClick={() =>
                      setOffset(
                        (offset + choices.length + dir) % choices.length,
                      )
                    }
                  >
                    {dir === 1 ? (
                      <ChevronRight size={18} />
                    ) : (
                      <ChevronLeft size={18} />
                    )}
                  </Button>
                ))}
            </div>
          </div>
          {mode === 1 && (
            <div className="mb-5 flex flex-wrap items-center gap-3">
              <Button asChild>
                <Link href="/outings?new=ride">
                  Plan a ride <ArrowRight size={16} />
                </Link>
              </Button>
              <Link
                className="text-sm font-semibold"
                href="/places?category=ride_destinations"
              >
                Find more destinations
              </Link>
            </div>
          )}
          {mode === 0 && (
            <div className="mb-5 flex gap-2">
              {["food", "cafes"].map((c) => (
                <Button key={c} asChild variant="outline" size="sm">
                  <Link href={"/places?category=" + c}>Search {c}</Link>
                </Button>
              ))}
            </div>
          )}
          {map && (
            <PinMap
              pins={cards.map((p) => ({ ...p, href: placeDetailHref(p) }))}
            />
          )}
          {(error || crew.guideError || crew.error) && (
            <p role="alert" className="my-4 text-sm text-destructive">
              {error || getErrorMessage(crew.guideError || crew.error)}{" "}
              <button className="underline" onClick={() => void crew.refresh()}>
                Refresh
              </button>
            </p>
          )}
          <div className="pick-grid">
            {cards.map((p, i) => {
              const saved = crew.saved.some(
                (s) =>
                  s.provider_data?.provider === "guide" &&
                  s.provider_data.provider_place_id === p.provider_place_id,
              );
              return (
                <article key={p.provider_place_id} className="relative min-w-0">
                  <Link href={placeDetailHref(p)} className="group block">
                    <div className="pick-photo">
                      <div
                        className="absolute inset-0 bg-cover bg-center transition duration-500 group-hover:scale-105"
                        style={{
                          backgroundImage:
                            "url(/photos/" + p.photo_ref + ".webp)",
                        }}
                      />
                      <span className="pick-tag">
                        {map ? i + 1 + ". " : ""}
                        {getCategory(p.category)?.label}
                      </span>
                    </div>
                    <h3 className="mt-3 font-display text-lg leading-tight font-semibold tracking-tight sm:text-[1.3rem]">
                      {p.name}
                    </h3>
                    <p className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground sm:text-sm">
                      <MapPin size={14} />
                      {p.area}
                    </p>
                  </Link>
                  {saved ? (
                    <Link
                      href="/places#saved"
                      className="save-dot text-primary"
                      aria-label={"Saved " + p.name}
                    >
                      <Check size={18} />
                    </Link>
                  ) : (
                    <button
                      className="save-dot text-foreground"
                      aria-label={"Save " + p.name}
                      disabled={!!busy}
                      onClick={() => void save(p)}
                    >
                      <Bookmark size={17} />
                    </button>
                  )}
                </article>
              );
            })}
          </div>
          <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              Covo guide · Representative photos and approximate locations
            </p>
            <Link
              className="flex items-center gap-2 text-sm font-bold text-primary"
              href="/places"
            >
              Explore all places <ArrowRight size={16} />
            </Link>
          </div>
        </section>
        <Link
          className="upcoming mt-9 flex items-center justify-between gap-3 rounded-2xl p-6 text-white sm:p-9"
          href="/outings"
        >
          <div>
            <p className="text-xs font-bold tracking-widest text-primary uppercase">
              {next ? "Up next" : "Outings"}
            </p>
            <h2 className="mt-2 font-display text-2xl">
              {next?.title ?? "Put a plan to the group"}
            </h2>
            {next?.start && (
              <p className="mt-2 text-sm">
                {new Date(next.start).toLocaleString("en-IN", {
                  timeZone: "Asia/Kolkata",
                })}{" "}
                IST
              </p>
            )}
          </div>
          <ArrowRight />
        </Link>
      </div>
      <dialog
        className="m-auto w-[92vw] max-w-md rounded-3xl bg-background p-6 text-foreground backdrop:bg-black/50"
        ref={dialog}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-3xl">Surprise me</h2>
          <button aria-label="Close" onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        <p className="my-4 text-sm text-muted-foreground">
          Draw from our Hyderabad guide, weighted by your group’s preferences,
          saves and trips. Costs and times are estimates.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            roll();
          }}
          onChange={() => {
            setRolled(false);
            setPick(undefined);
          }}
        >
          <Label>
            Area
            <Input
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="Anywhere"
            />
          </Label>
          <div className="my-4 grid grid-cols-2 gap-3">
            <Label>
              ₹ per person
              <Input
                type="number"
                min="0"
                placeholder="Any budget"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
            </Label>
            <Label>
              Time available
              <Select
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
              >
                <option value="">Any time</option>
                {[1, 2, 3, 6].map((n) => (
                  <option key={n} value={60 * n}>
                    {n} hr
                  </option>
                ))}
              </Select>
            </Label>
          </div>
          <Button>
            <Dices size={17} />
            {rolled ? "Roll again" : "Pick for us"}
          </Button>
        </form>
        {pick ? (
          <Link
            href={placeDetailHref(pick)}
            className="mt-5 block rounded-2xl bg-card p-4"
          >
            <span className="flex items-center justify-between font-bold">
              {pick.name}
              <ArrowUpRight size={18} />
            </span>
            <span className="text-sm">
              {pick.area} · ₹{estimates[pick.provider_place_id]![0]} ·{" "}
              {estimates[pick.provider_place_id]![1]} min
            </span>
          </Link>
        ) : rolled ? (
          <p role="status" className="mt-4 text-sm">
            No matches. Try more time or a wider area.
          </p>
        ) : null}
      </dialog>
    </div>
  );
}
