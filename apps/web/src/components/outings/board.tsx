"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  Heart,
  MapPin,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/field";
import { PinMap } from "@/components/places/pin-map";
import { getErrorMessage } from "@/lib/api-client";
import {
  consensus,
  directions,
  type Plan,
  type ResponseData,
} from "@/lib/adventures";
import { Album } from "./album";
import { Editor, coordinates, ist } from "./editor";
import { useCrew, type Crew } from "./use-crew";

function votes(p: Plan) {
  return Object.values(p.contributions).filter((r) => r.vote).length;
}
function pins(crew: Crew, p: Plan) {
  return p.stops.map((s) => {
    const c = coordinates(crew, s);
    return {
      name: s.name,
      latitude: c?.[0] ?? null,
      longitude: c?.[1] ?? null,
      href: s.place_id ? "/places/" + s.place_id : undefined,
    };
  });
}
function PlanCard({
  plan: p,
  crew,
  edit,
}: {
  plan: Plan;
  crew: Crew;
  edit: (p: Plan, mode: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [map, setMap] = useState(false);
  const path = "/outings/" + p.id;
  const idea = p.state === "idea",
    done = p.state === "completed";
  const mine = p.contributions[crew.me] ?? {};
  const responses = Object.entries(p.contributions);
  const groupChoice = consensus(Object.values(p.contributions));
  const going = responses.filter(([, c]) => c.rsvp === "going");
  const total = responses.reduce((sum, [, r]) => sum + (r.spent ?? 0), 0);
  function name(id: string) {
    return (
      crew.people.find((m) => m.user_id === id)?.display_name ?? "Former member"
    );
  }
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await fn();
      setMessage("Saved");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  function respond(payload: ResponseData) {
    void run(() => crew.write(path + "/me", "PATCH", payload));
  }
  const days = [...new Set(p.stops.map((s) => s.day))];
  const image =
    p.kind === "ride"
      ? "road"
      : p.kind === "trip"
        ? "horizon"
        : (crew.guide.find((g) => g.name === p.stops[0]?.name)?.photo_ref ??
          "lake");
  return (
    <article className="panel story-card">
      <fieldset className="min-w-0 space-y-4" disabled={busy}>
        <div
          className="story-cover"
          style={{ backgroundImage: "url(/photos/" + image + ".webp)" }}
        >
          <div className="min-w-0">
            <p className="eyebrow">
              {p.kind} · {name(p.author)}
            </p>
            <h2 className="mt-1 font-display text-2xl leading-tight font-semibold tracking-tight">
              {p.title}
            </h2>
          </div>
        </div>
        <div className="space-y-2 text-sm">
          <p className="flex items-center gap-2 font-semibold">
            <CalendarDays size={16} />
            {p.start
              ? new Date(p.start).toLocaleString("en-IN", {
                  timeZone: "Asia/Kolkata",
                  dateStyle: "medium",
                  timeStyle: "short",
                }) + " IST"
              : "Time open"}
          </p>
          {p.meeting && (
            <p className="flex items-center gap-2">
              <MapPin size={16} />
              Meet at {p.meeting}
            </p>
          )}
          {p.budget != null && (
            <p>₹{p.budget.toLocaleString("en-IN")} per person</p>
          )}
          {p.notes && (
            <p className="whitespace-pre-wrap text-muted-foreground">
              {p.notes}
            </p>
          )}
          {p.link && (
            <a
              className="inline-flex items-center font-bold text-primary"
              target="_blank"
              rel="noopener noreferrer"
              href={p.link}
            >
              Open shared link <ArrowUpRight size={16} />
            </a>
          )}
        </div>
        <div className="plan-route space-y-2 rounded-2xl bg-background p-4 text-sm">
          {days.map((day) => {
            const stops = p.stops.filter((s) => s.day === day);
            return (
              <div key={day}>
                {days.length > 1 && <strong>Day {day} · </strong>}
                {stops.map((s) => s.name).join(" → ")}
                {!done &&
                  Array.from(
                    { length: Math.ceil(stops.length / 4) },
                    (_, i) => (
                      <a
                        key={i}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 flex items-center gap-1 text-xs font-bold text-primary"
                        href={directions(
                          stops.slice(i * 4, i * 4 + 4),
                          i
                            ? stops[i * 4 - 1]!.name
                            : day === 1
                              ? p.meeting
                              : "",
                          p.kind === "ride",
                        )}
                      >
                        Directions {stops.length > 4 ? i + 1 : ""}
                        <ArrowUpRight size={14} />
                      </a>
                    ),
                  )}
              </div>
            );
          })}
          {pins(crew, p).some((pin) => pin.latitude != null) && (
            <button className="text-xs font-bold" onClick={() => setMap(!map)}>
              {map ? "Hide map" : "Show mapped stops"}
            </button>
          )}
          {map && <PinMap pins={pins(crew, p)} route />}
        </div>
        {idea && groupChoice.slots.length > 0 && (
          <p className="text-sm">
            Best overlap ·{" "}
            {ist(new Date(groupChoice.slots[0]![0])).replace("T", " ")} IST ·{" "}
            {groupChoice.slots[0]![1]} free
          </p>
        )}
        {idea && groupChoice.limit != null && (
          <p className="text-sm">Lowest member limit · ₹{groupChoice.limit}</p>
        )}
        {idea ? (
          <div className="space-y-3">
            <p className="text-sm">
              {votes(p)} {votes(p) === 1 ? "vote" : "votes"} ·{" "}
              {responses
                .filter(([, r]) => r.vote)
                .map(([id]) => name(id))
                .join(", ")}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                aria-pressed={!!mine.vote}
                onClick={() => respond({ vote: !mine.vote })}
              >
                <Heart size={16} fill={mine.vote ? "currentColor" : "none"} />
                {mine.vote ? "Undo vote" : "Vote"}
              </Button>
              <Button onClick={() => edit(p, "plan")}>Make a plan</Button>
            </div>
          </div>
        ) : (
          <div>
            <p className="text-sm font-semibold">
              {going.length} {done ? "joined" : "going"} ·{" "}
              {going.map(([id]) => name(id)).join(", ")}
            </p>
            {!done && (
              <div className="mt-3 flex flex-wrap gap-2">
                {(["going", "maybe", "out"] as const).map((r) => (
                  <Button
                    key={r}
                    size="sm"
                    variant={mine.rsvp === r ? "default" : "outline"}
                    aria-pressed={mine.rsvp === r}
                    onClick={() => respond({ rsvp: r })}
                  >
                    {{ going: "Going", maybe: "Maybe", out: "Can't go" }[r]}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}
        {done && <Album crew={crew} plan={p} run={run} />}
        {responses.map(
          ([id, r]) =>
            (done ? r.memory : r.availability) && (
              <p className="text-sm" key={id}>
                <strong>{name(id)}</strong> · {done ? r.memory : r.availability}
              </p>
            ),
        )}
        <details className="border-y py-3 text-sm" open={done || undefined}>
          <summary className="font-semibold">
            {done
              ? "Memories & expenses"
              : idea
                ? "Share availability & budget"
                : "Availability & expenses"}
            {total > 0 ? " · ₹" + total + " spent" : ""}
          </summary>
          <form
            className="mt-4 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              respond({
                ...(done
                  ? { memory: String(data.get("note")) }
                  : { availability: String(data.get("note")) }),
                ...(!idea
                  ? { spent: Number(data.get("spent")) }
                  : {
                      slots: data
                        .getAll("slot")
                        .filter(Boolean)
                        .map((time) => time + ":00+05:30"),
                      limit: data.get("limit")
                        ? Number(data.get("limit"))
                        : null,
                    }),
              });
            }}
          >
            <Label>
              {done ? "Your memory" : "When works for you?"}
              <Input
                name="note"
                maxLength={500}
                placeholder={
                  done ? "Best moment of the day" : "Sunday after 5, up to ₹500"
                }
                defaultValue={done ? mine.memory : mine.availability}
              />
            </Label>
            {idea && (
              <>
                <Label>
                  My limit (₹)
                  <Input
                    name="limit"
                    type="number"
                    min={0}
                    max={10000000}
                    defaultValue={mine.limit ?? ""}
                  />
                </Label>
                {[0, 1].map((i) => (
                  <Label key={i}>
                    Available time {i + 1} (IST)
                    <Input
                      type="datetime-local"
                      name="slot"
                      defaultValue={
                        mine.slots?.[i] ? ist(new Date(mine.slots[i]!)) : ""
                      }
                    />
                  </Label>
                ))}
              </>
            )}
            {!idea && (
              <>
                <Label>
                  What you paid in total (₹)
                  <Input
                    type="number"
                    name="spent"
                    min={0}
                    max={10000000}
                    defaultValue={mine.spent ?? 0}
                  />
                </Label>
                {responses
                  .filter(([, r]) => r.spent)
                  .map(([id, r]) => (
                    <p key={id}>
                      {name(id)} paid ₹{r.spent}
                    </p>
                  ))}
                {going.length > 0 && total > 0 && (
                  <p>
                    Equal share among {going.length} · ₹
                    {(total / going.length).toFixed(2)} each
                  </p>
                )}
              </>
            )}
            <Button variant="outline" size="sm">
              Save response
            </Button>
          </form>
        </details>
        <div className="flex flex-wrap items-center gap-2">
          {!done && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => edit(p, p.state)}
            >
              Edit
            </Button>
          )}
          {p.state === "planned" && (
            <Button
              size="sm"
              onClick={() => {
                if (confirm("Complete this outing and move it to Memories?"))
                  void run(() =>
                    crew.write(path, "PATCH", { ...p, state: "completed" }),
                  );
              }}
            >
              Mark complete
            </Button>
          )}
          {(p.author === crew.me || crew.group?.role !== "member") && (
            <Button
              variant="ghost"
              className="ml-auto text-destructive"
              size="icon"
              aria-label="Delete outing"
              onClick={() => {
                if (confirm("Delete this outing and its photos for everyone?"))
                  void run(() => crew.write(path, "DELETE"));
              }}
            >
              <Trash2 size={16} />
            </Button>
          )}
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : (
          <p role="status" className="text-xs text-muted-foreground">
            {busy ? "Saving…" : message}
          </p>
        )}
      </fieldset>
    </article>
  );
}

export function Board({
  memories = false,
  initial = "",
  placeId = null,
}: {
  memories?: boolean;
  initial?: string;
  placeId?: string | null;
}) {
  const crew = useCrew();
  const router = useRouter();
  const [editor, setEditor] = useState(initial);
  const [editing, setEditing] = useState<Plan>();
  const [showMap, setShowMap] = useState(false);
  function edit(plan: Plan | undefined, mode: string) {
    setEditing(plan);
    setEditor(mode);
    window.scrollTo(0, 0);
  }
  const completed = crew.plans
    .filter((p) => p.state === "completed")
    .sort((a, b) => Date.parse(b.start!) - Date.parse(a.start!));
  const planned = crew.plans
    .filter((p) => p.state === "planned")
    .sort((a, b) => Date.parse(a.start!) - Date.parse(b.start!));
  const ideas = crew.plans
    .filter((p) => p.state === "idea")
    .sort((a, b) => votes(b) - votes(a));
  const sections = memories
    ? [{ label: "Timeline", items: completed }]
    : [
        { label: "Upcoming", items: planned },
        { label: "Up for a vote", items: ideas },
      ];
  if (crew.loading) return <p role="status">Loading your group…</p>;
  if (crew.error)
    return (
      <div role="alert">
        {getErrorMessage(crew.error)}{" "}
        <Button onClick={() => void crew.refresh()}>Try again</Button>
      </div>
    );
  if (editor)
    return (
      <Editor
        crew={crew}
        initial={editor}
        plan={editing}
        placeId={placeId}
        finish={() => {
          setEditor("");
          setEditing(undefined);
          if (initial) router.replace("/outings");
        }}
      />
    );
  return (
    <>
      <div
        className={
          "travel-banner flex flex-wrap items-center justify-between gap-5 " +
          (memories ? "memory-banner" : "ride-banner")
        }
      >
        <div>
          <p className="eyebrow mb-2">{crew.group?.name}</p>
          <h1 className="page-title">
            {memories ? "Our memories" : "Outings"}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {memories ? (
            <Button variant="outline" onClick={() => setShowMap(!showMap)}>
              {showMap ? "Hide map" : "Memory map"}
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => edit(undefined, "idea")}>
                Suggest an idea
              </Button>
              <Button onClick={() => edit(undefined, "plan")}>
                <Plus size={16} />
                Plan outing
              </Button>
            </>
          )}
          <Button
            size="icon"
            variant="ghost"
            className="text-white hover:text-foreground"
            aria-label="Refresh board"
            onClick={() => void crew.refresh()}
          >
            <RotateCcw size={16} />
          </Button>
        </div>
      </div>
      {memories ? (
        <p className="mt-4 text-muted-foreground">
          Outings · {completed.length}　Places ·{" "}
          {new Set(completed.flatMap((p) => p.stops.map((s) => s.name))).size}
          　Photos · {completed.reduce((n, p) => n + p.photos.length, 0)}
        </p>
      ) : (
        completed.length > 0 && (
          <Link
            href="/outings/memories"
            className="mt-4 inline-block text-sm font-semibold text-primary"
          >
            View {completed.length} completed in Memories →
          </Link>
        )
      )}
      {showMap && <PinMap pins={completed.flatMap((p) => pins(crew, p))} />}
      {sections.every((s) => !s.items.length) && (
        <div
          className="my-8 flex min-h-80 flex-col justify-end rounded-3xl bg-cover bg-center p-7 text-white sm:p-12"
          style={{
            backgroundImage:
              "linear-gradient(0deg,#101e18d9,transparent),url(/photos/" +
              (memories ? "horizon" : "road") +
              ".webp)",
          }}
        >
          <h2 className="font-display text-4xl tracking-tight">
            {memories
              ? "Your first story starts here"
              : "A free evening? A long weekend?"}
          </h2>
          <p className="mt-2 text-sm">
            {memories
              ? "Mark an outing complete to add photos and stories."
              : "Start with a suggestion, or set a time and invite the group."}
          </p>
          <Button
            variant="outline"
            className="mt-5 w-fit text-foreground"
            asChild
          >
            <Link href={memories ? "/outings" : "/places#saved"}>
              {memories ? "Open outings" : "See saved places"}
            </Link>
          </Button>
        </div>
      )}
      {sections.map(
        ({ label, items }) =>
          items.length > 0 && (
            <section className="mt-8" key={label}>
              <h2 className="mb-4 font-display text-2xl font-semibold">
                {label} · {items.length}
              </h2>
              <div
                className={
                  items.length === 1
                    ? "solo-plan"
                    : "grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3"
                }
              >
                {items.map((p) => (
                  <PlanCard key={p.id} crew={crew} plan={p} edit={edit} />
                ))}
              </div>
            </section>
          ),
      )}
    </>
  );
}
