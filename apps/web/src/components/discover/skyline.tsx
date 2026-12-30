"use client";

import {
  ArrowRight,
  ArrowUpRight,
  MapPin,
  Maximize2,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Search,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { placeDetailHref } from "@/lib/places";
import type { PlaceSummary, SavedPlaceRead } from "@/lib/types";
import { startAmbience } from "./ambience";

const frames = [
  {
    id: "city",
    name: "Charminar",
    area: "Old City",
    description:
      "Walk the bazaar lanes, stop for Irani chai and watch the old city light up.",
  },
  {
    id: "lake",
    name: "Hussain Sagar",
    area: "Necklace Road",
    description:
      "Follow the promenade and catch the last light across the water.",
  },
  {
    id: "road",
    name: "Ananthagiri Hills",
    area: "Vikarabad",
    description:
      "Head out early for forest trails and a slow morning above the valley.",
  },
  {
    id: "fort",
    name: "Golconda Fort",
    area: "Ibrahim Bagh",
    description:
      "Climb the ramparts for a wide view of Hyderabad from the old citadel.",
  },
];

function SoundSwitch() {
  const sound = useRef<ReturnType<typeof startAmbience> | null>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => () => sound.current?.stop(), []);
  const label = playing ? "Mute nature sounds" : "Play nature sounds";
  return (
    <button
      type="button"
      aria-pressed={playing}
      aria-label={label}
      title={label}
      className="sky-button"
      onClick={() => {
        if (sound.current) {
          sound.current.stop();
          sound.current = null;
        } else sound.current = startAmbience();
        setPlaying(Boolean(sound.current));
      }}
    >
      {playing ? <Volume2 size={18} /> : <VolumeX size={18} />}
    </button>
  );
}

function GuideSearch({ guide }: { guide: PlaceSummary[] }) {
  const [q, setQ] = useState("");
  const [show, setShow] = useState(false);
  const router = useRouter();
  const query = q.trim().toLowerCase();
  const matches = guide
    .filter((p) =>
      [p.name, p.area, p.category].some((s) =>
        s?.toLowerCase().includes(query),
      ),
    )
    .slice(0, 4);
  return (
    <form
      action="/places"
      className="sky-search"
      role="search"
      onSubmit={(e) => {
        const exact = matches.find((p) => p.name.toLowerCase() === query);
        if (exact) {
          e.preventDefault();
          router.push(placeDetailHref(exact));
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setShow(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setShow(false);
          e.currentTarget.querySelector("input")?.focus();
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          const list = Array.from(
            e.currentTarget.querySelectorAll<HTMLElement>("input,a"),
          );
          if (list.length < 2) return;
          e.preventDefault();
          const current = list.indexOf(e.target as HTMLElement);
          list[
            (current + (e.key === "ArrowDown" ? 1 : -1) + list.length) %
              list.length
          ]?.focus();
        }
      }}
    >
      <Search size={20} className="shrink-0 text-[#596362]" />
      <input
        aria-label="Search places"
        name="q"
        autoComplete="off"
        maxLength={120}
        value={q}
        onFocus={() => setShow(true)}
        onChange={(e) => {
          setQ(e.target.value);
          setShow(true);
        }}
        placeholder="Search Hyderabad…"
      />
      <button className="search-go" aria-label="Find places">
        <ArrowRight size={21} />
      </button>
      {show && query && matches.length > 0 && (
        <div className="guide-suggestions">
          {matches.map((p) => (
            <Link
              key={p.provider_place_id}
              href={placeDetailHref(p)}
              onMouseDown={(e) => e.preventDefault()}
            >
              <MapPin size={16} />
              <span>
                {p.name}
                <small>{p.area}</small>
              </span>
              <ArrowRight size={15} className="ml-auto" />
            </Link>
          ))}
        </div>
      )}
    </form>
  );
}

export function Skyline({
  guide,
  saved,
  save,
  busy,
}: {
  guide: PlaceSummary[];
  saved: SavedPlaceRead[];
  save: (place: PlaceSummary) => Promise<void>;
  busy: boolean;
}) {
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const frame = frames[index]!;
  const place = guide.find((p) => p.provider_place_id === frame.id);
  const existing = saved.find(
    (p) =>
      p.provider_data?.provider === "guide" &&
      p.provider_data.provider_place_id === frame.id,
  );
  const href = place ? placeDetailHref(place) : "/places/p/guide/" + frame.id;
  function change(dir: number) {
    setIndex((i) => (i + frames.length + dir) % frames.length);
  }
  const navigation = (
    <div className="frame-step">
      <button
        className="sky-button"
        aria-label="Previous destination"
        onClick={() => change(-1)}
      >
        <ChevronLeft size={21} />
      </button>
      <span>
        0{index + 1}{" "}
        <i>
          <b style={{ left: index * 25 + "%" }} />
        </i>{" "}
        0{frames.length}
      </span>
      <button
        className="sky-button"
        aria-label="Next destination"
        onClick={() => change(1)}
      >
        <ChevronRight size={21} />
      </button>
    </div>
  );
  const gestures = {
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      start.current =
        t && e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const t = e.changedTouches[0];
      if (t && start.current) {
        const dx = t.clientX - start.current.x;
        if (
          Math.abs(dx) > 65 &&
          Math.abs(dx) > Math.abs(t.clientY - start.current.y) * 1.5
        )
          change(dx < 0 ? 1 : -1);
      }
      start.current = null;
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.defaultPrevented ||
        e.altKey
      )
        return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        change(e.key === "ArrowLeft" ? -1 : 1);
      }
    },
  };
  return (
    <section
      className={"feature feature-" + frame.id}
      aria-label="Featured Hyderabad destinations"
      {...gestures}
    >
      <div className="scene" aria-hidden>
        {frames.map((f, i) => (
          <div
            key={f.id}
            className={i === index ? "in-frame" : ""}
            style={{ backgroundImage: "url(/photos/" + f.id + ".webp)" }}
          />
        ))}
      </div>
      <div className="wrap feature-inner">
        <div className="feature-copy" aria-live="polite" key={frame.id}>
          <p className="kicker">
            <span /> City spotlight <i /> {frame.area}
          </p>
          <h1>{frame.name}</h1>
          <p className="synopsis">{frame.description}</p>
        </div>
        <div className="feature-actions">
          <Link className="get-there" href={href}>
            Explore place <ArrowUpRight size={19} />
          </Link>
          {existing ? (
            <Link
              href="/places#saved"
              aria-label="View saved places"
              title="Saved to your group"
              className="sky-button saved"
            >
              <BookmarkCheck size={19} />
            </Link>
          ) : (
            <button
              className="sky-button"
              onClick={() => place && void save(place)}
              disabled={!place || busy}
              aria-label={"Save " + frame.name + " to your group"}
            >
              <Bookmark size={19} />
            </button>
          )}
          <button
            className="sky-button"
            onClick={() => dialog.current?.showModal()}
            aria-label="Full screen photos"
            title="Full screen photos"
          >
            <Maximize2 size={17} />
          </button>
        </div>
        <div className="feature-tools">
          <GuideSearch guide={guide} />
          <SoundSwitch />
        </div>
        {navigation}
      </div>
      <dialog ref={dialog} className="lightbox" aria-label="Destination photos">
        <div
          className="photo-stage"
          style={{ backgroundImage: "url(/photos/" + frame.id + ".webp)" }}
        />
        <button
          className="sky-button"
          onClick={() => dialog.current?.close()}
          aria-label="Close photos"
        >
          <X size={21} />
        </button>
        <div className="lightbox-bottom">
          <Link href={href} onClick={() => dialog.current?.close()}>
            {frame.name} <ArrowUpRight />
          </Link>
          {navigation}
        </div>
      </dialog>
    </section>
  );
}
