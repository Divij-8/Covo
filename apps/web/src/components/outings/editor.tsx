"use client";
import { useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/field";
import { getErrorMessage } from "@/lib/api-client";
import {
  dayPlan,
  rankGuide,
  parseShare,
  consensus,
  importedName,
  km,
  type Plan,
  type Stop,
} from "@/lib/adventures";
import type { Crew } from "./use-crew";

export function ist(date: Date) {
  return new Date(date.getTime() + 19800000).toISOString().slice(0, 16);
}
export function coordinates(crew: Crew, stop: Stop): [number, number] | null {
  const p = stop.place_id
    ? crew.saved.find((p) => p.place_id === stop.place_id)?.provider_data
    : crew.guide.find((p) => p.name === stop.name);
  return p?.latitude != null && p.longitude != null
    ? [p.latitude, p.longitude]
    : null;
}
export function Editor({
  crew,
  plan,
  initial,
  placeId,
  finish,
}: {
  crew: Crew;
  plan?: Plan;
  initial: string;
  placeId: string | null;
  finish: (state?: string) => void;
}) {
  const place = crew.saved.find((p) => p.place_id === placeId);
  const groupChoice = consensus(Object.values(plan?.contributions ?? {}));
  const [kind, setKind] = useState(
    plan?.kind ??
      (initial === "ride" || place?.category === "ride_destinations"
        ? "ride"
        : "outing"),
  );
  const [idea, setIdea] = useState(initial === "idea");
  const [title, setTitle] = useState(
    plan?.title ?? place?.provider_data?.name ?? "",
  );
  const [start, setStart] = useState(
    plan?.start
      ? ist(new Date(plan.start))
      : groupChoice.slots.length
        ? ist(new Date(groupChoice.slots[0]![0]))
        : "",
  );
  const [stops, setStops] = useState<Stop[]>(
    plan?.stops ?? [
      {
        day: 1,
        name: place?.provider_data?.name ?? "",
        place_id: place?.place_id,
      },
    ],
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [budget, setBudget] = useState(
    String(
      plan?.budget ?? groupChoice.limit ?? crew.preferences?.budget_max ?? "",
    ),
  );
  const [windowMinutes, setWindowMinutes] = useState(360);
  const [hint, setHint] = useState("");
  function generate() {
    const cap = budget === "" ? -1 : Number(budget);
    const ranked = rankGuide(
      crew.guide,
      crew.saved,
      crew.plans,
      cap,
      windowMinutes,
      "",
      crew.preferences,
    );
    const picks = dayPlan(ranked, cap, windowMinutes, kind === "ride");
    if (!picks.length) {
      setHint(
        "No guide stops fit those limits. Try a different budget or duration.",
      );
      return;
    }
    if (
      stops.some((s) => s.name) &&
      !confirm("Replace the current stops with a suggested day?")
    )
      return;
    setStops(
      picks.map((p) => ({
        name: p.name,
        day: 1,
        place_id: crew.saved.find((s) => s.place_id === p.place_id)?.place_id,
      })),
    );
    setHint(
      "Suggested from your group’s preferences and history. Check travel times and prices before leaving.",
    );
  }
  const [speed, setSpeed] = useState(40);
  const coords = stops.map((s) => coordinates(crew, s));
  const distance =
    coords.every(Boolean) && coords.length > 1
      ? coords.slice(1).reduce((sum, c, i) => sum + km(coords[i]!, c!), 0)
      : 0;
  function replace(i: number, s: Stop) {
    setStops(stops.map((item, j) => (j === i ? s : item)));
  }
  function move(i: number, j: number) {
    const copy = stops.slice();
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
    setStops(copy.map((s, k) => ({ ...s, day: stops[k]!.day })));
  }
  function optimize() {
    const remaining = stops.slice(1);
    const ordered = stops.slice(0, 1);
    while (remaining.length) {
      const last = coordinates(crew, ordered.at(-1)!)!;
      remaining.sort(
        (a, b) =>
          a.day - b.day ||
          km(last, coordinates(crew, a)!) - km(last, coordinates(crew, b)!),
      );
      ordered.push(remaining.shift()!);
    }
    setStops(ordered);
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const state = idea ? "idea" : "planned";
    if (stops.some((s, i) => i && s.day < stops[i - 1]!.day))
      return setError("Put stops in day order.");
    setBusy(true);
    setError("");
    try {
      await crew.write(
        "/outings" + (plan ? "/" + plan.id : ""),
        plan ? "PATCH" : "POST",
        {
          state,
          kind,
          title: title.trim() || stops[0]!.name,
          stops,
          start: start ? start + ":00+05:30" : null,
          budget: form.get("budget") ? Number(form.get("budget")) : null,
          meeting: form.get("meeting"),
          notes: form.get("notes"),
          link: form.get("link") || null,
          revision: plan?.revision ?? 0,
        },
      );
      finish(state);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="panel mx-auto max-w-3xl space-y-5" onSubmit={submit}>
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-display text-3xl tracking-tight">
          {idea
            ? "Suggest an idea"
            : plan?.state === "planned"
              ? "Edit outing"
              : "Plan an outing"}
        </h2>
        <Button
          variant="outline"
          type="button"
          size="icon"
          aria-label="Close editor"
          onClick={() => finish()}
        >
          <X size={18} />
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {(["outing", "ride", "trip"] as const).map((k) => (
          <Button
            type="button"
            key={k}
            size="sm"
            aria-pressed={kind === k}
            variant={kind === k ? "default" : "outline"}
            onClick={() => {
              setKind(k);
              if (k !== "trip") setStops(stops.map((s) => ({ ...s, day: 1 })));
            }}
          >
            {k === "ride"
              ? "Ride mode"
              : k === "trip"
                ? "Multi-day trip"
                : "Day out"}
          </Button>
        ))}
      </div>
      <Label>
        Title
        <Input
          maxLength={150}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Defaults to your first stop"
        />
      </Label>
      <Label>
        Shared link (optional)
        <Input
          name="link"
          type="url"
          onPaste={(e) => {
            const incoming = parseShare(e.clipboardData.getData("text"));
            if (incoming.url && incoming.name && !stops[0]!.name) {
              e.preventDefault();
              e.currentTarget.value = incoming.url;
              replace(0, { day: 1, name: incoming.name });
            }
          }}
          pattern="https?://.+"
          maxLength={2000}
          defaultValue={plan?.link ?? ""}
          placeholder="Paste a Maps link or Instagram reel"
          onChange={(e) => {
            const name = importedName(e.target.value);
            if (name && !stops[0]!.name) replace(0, { name, day: 1 });
          }}
        />
        <span className="mt-1 block text-xs font-normal text-muted-foreground">
          Paste a named Maps link or a reel with its caption. For a bare reel
          URL, enter the place below.
        </span>
      </Label>
      <div className="space-y-3">
        {!plan && kind !== "trip" && (
          <details className="rounded-2xl border p-4 text-sm">
            <summary className="font-semibold">
              Suggest a day from the Hyderabad guide
            </summary>
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <Label>
                Available time
                <Select
                  value={windowMinutes}
                  onChange={(e) => setWindowMinutes(+e.target.value)}
                >
                  {[2, 4, 6, 8, 12].map((h) => (
                    <option key={h} value={h * 60}>
                      {h} hours
                    </option>
                  ))}
                </Select>
              </Label>
              <Label>
                ₹ per person
                <Input
                  type="number"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  min={0}
                  placeholder="Flexible"
                />
              </Label>
              <Button
                type="button"
                variant="outline"
                className="mb-1.5"
                onClick={generate}
              >
                Build itinerary
              </Button>
            </div>
            {hint && (
              <p role="status" className="mt-3">
                {hint}
              </p>
            )}
          </details>
        )}
        {stops.map((s, i) => (
          <div key={i} className="rounded-2xl bg-background p-3">
            <div className="mb-2 flex items-center gap-2">
              <strong className="mr-auto text-sm">Stop {i + 1}</strong>
              {kind === "trip" && (
                <label className="flex items-center gap-1 text-xs">
                  Day{" "}
                  <Input
                    className="w-18 px-2"
                    required
                    type="number"
                    min={1}
                    max={90}
                    value={s.day || ""}
                    onChange={(e) =>
                      replace(i, { ...s, day: Number(e.target.value) })
                    }
                  />
                </label>
              )}
              {stops.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Move up"
                    disabled={!i}
                    className="p-2 disabled:opacity-30"
                    onClick={() => move(i, i - 1)}
                  >
                    <ArrowUp size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    disabled={i === stops.length - 1}
                    className="p-2 disabled:opacity-30"
                    onClick={() => move(i, i + 1)}
                  >
                    <ArrowDown size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label="Remove stop"
                    onClick={() => setStops(stops.filter((_, j) => j !== i))}
                  >
                    <Trash2 size={16} />
                  </button>
                </>
              )}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                aria-label={"Destination " + (i + 1)}
                required
                maxLength={150}
                placeholder="Place or activity"
                value={s.name}
                onChange={(e) =>
                  replace(i, { day: s.day, name: e.target.value })
                }
              />
              <Select
                aria-label={"Choose stop " + (i + 1)}
                value={s.place_id ?? ""}
                onChange={(e) => {
                  const p = crew.saved.find(
                    (p) => p.place_id === e.target.value,
                  );
                  const guide = crew.guide.find(
                    (g) => g.provider_place_id === e.target.value,
                  );
                  if (p?.provider_data || guide)
                    replace(i, {
                      day: s.day,
                      place_id:
                        p?.place_id ??
                        crew.saved.find(
                          (saved) => saved.place_id === guide?.place_id,
                        )?.place_id ??
                        null,
                      name: p?.provider_data?.name ?? guide!.name,
                    });
                }}
              >
                <option value="">Choose a place…</option>
                <optgroup label="Our Places">
                  {crew.saved
                    .filter((p) => p.provider_data)
                    .map((p) => (
                      <option key={p.place_id} value={p.place_id ?? ""}>
                        {p.provider_data?.name}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="Hyderabad guide">
                  {crew.guide.map((p) => (
                    <option
                      key={p.provider_place_id}
                      value={p.provider_place_id}
                    >
                      {p.name}
                    </option>
                  ))}
                </optgroup>
              </Select>
            </div>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            type="button"
            disabled={stops.length >= 30}
            onClick={() =>
              setStops([...stops, { day: stops.at(-1)!.day, name: "" }])
            }
          >
            <Plus size={15} /> Add stop
          </Button>
          {distance > 0 && stops.length > 2 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={optimize}
            >
              Nearest stop first
            </Button>
          )}
        </div>
        {kind === "ride" && (
          <div className="rounded-2xl bg-[#e5efe4] p-4 text-sm">
            {distance > 0 ? (
              <>
                <label>
                  Assumed speed · {speed} km/h
                  <input
                    className="mx-2 align-middle"
                    type="range"
                    min={10}
                    max={80}
                    step={5}
                    value={speed}
                    onChange={(e) => setSpeed(+e.target.value)}
                  />
                </label>
                <p>
                  {distance.toFixed(1)} km straight line between stops ·{" "}
                  {Math.ceil((distance / speed) * 60)} min at that speed. Check
                  the road route before leaving.
                </p>
              </>
            ) : (
              "Choose two or more mapped stops to estimate the distance. Include your starting point as stop 1."
            )}
          </div>
        )}
      </div>
      {groupChoice.slots.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          Preferred times (IST)
          {groupChoice.slots.map(([time, count]) => (
            <Button
              type="button"
              key={time}
              variant="outline"
              size="sm"
              onClick={() => setStart(ist(new Date(time)))}
            >
              {ist(new Date(time)).replace("T", " ")} · {count} free
            </Button>
          ))}
        </div>
      )}
      {groupChoice.limit != null && (
        <p className="text-sm">Lowest member limit · ₹{groupChoice.limit}</p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <Label>
            Start in Hyderabad (IST)
            <Input
              required={!idea}
              type="datetime-local"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </Label>
          <button
            className="text-xs font-bold text-primary"
            type="button"
            onClick={() => setStart(ist(new Date()))}
          >
            Leave now
          </button>
        </div>
        <Label>
          Budget per person (₹)
          <Input
            type="number"
            name="budget"
            min={0}
            max={10000000}
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            placeholder="Flexible"
          />
        </Label>
      </div>
      <Label>
        Meeting point
        <Input
          name="meeting"
          maxLength={500}
          defaultValue={plan?.meeting}
          placeholder="Where should everyone meet?"
        />
      </Label>
      <Label>
        Notes
        <Textarea
          name="notes"
          maxLength={500}
          defaultValue={plan?.notes}
          placeholder="Timings, food stops, things to bring…"
        />
      </Label>
      {plan?.state !== "planned" && (
        <label className="flex items-center gap-2 text-sm">
          <input
            className="size-4"
            type="checkbox"
            checked={idea}
            onChange={(e) => setIdea(e.target.checked)}
          />{" "}
          Ask the group to vote first
        </label>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button disabled={busy} className="w-full">
        {busy
          ? "Saving…"
          : idea
            ? "Share suggestion"
            : plan?.state === "planned"
              ? "Save changes"
              : "Confirm outing"}
      </Button>
    </form>
  );
}
