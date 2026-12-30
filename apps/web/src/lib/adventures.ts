import type {
  DiscoveryCategory,
  PlaceSummary,
  SavedPlaceRead,
} from "./types.ts";

export type Stop = { name: string; place_id?: string | null; day: number };
export type ResponseData = {
  vote?: boolean;
  slots?: string[];
  limit?: number | null;
  rsvp?: "going" | "maybe" | "out";
  availability?: string;
  spent?: number;
  memory?: string;
};
export type Plan = {
  id: string;
  revision: number;
  state: "idea" | "planned" | "completed";
  kind: "outing" | "ride" | "trip";
  author: string;
  title: string;
  meeting: string;
  start: string | null;
  notes: string;
  budget: number | null;
  link: string | null;
  stops: Stop[];
  contributions: Record<string, ResponseData>;
  photos: { id: string; author: string }[];
};
export type Mark = {
  place_id: string;
  user_id: string;
  note: string;
  visited: boolean;
  favorite: boolean;
};
export const art: Record<DiscoveryCategory, string> = {
  food: "food",
  cafes: "cafe",
  activities: "city",
  viewpoints: "lake",
  ride_destinations: "road",
  hidden_gems: "fort",
};
export const estimates: Record<string, [number, number]> = {
  cafe: [500, 90],
  road: [800, 360],
  food: [400, 60],
  city: [200, 120],
  lake: [100, 60],
  coffee: [450, 60],
  fort: [250, 150],
  bowling: [700, 120],
};
export function directions(stops: Stop[], meeting: string, ride: boolean) {
  const url = new URL("https://www.google.com/maps/dir/");
  url.searchParams.set("api", "1");
  if (meeting) url.searchParams.set("origin", meeting);
  url.searchParams.set("destination", stops[stops.length - 1]!.name);
  if (stops.length > 1)
    url.searchParams.set(
      "waypoints",
      stops
        .slice(0, -1)
        .map((s) => s.name)
        .join("|"),
    );
  url.searchParams.set("travelmode", ride ? "two-wheeler" : "driving");
  return url.href;
}
export function importedName(raw: string) {
  try {
    const url = new URL(raw);
    if (!["https:", "http:"].includes(url.protocol)) return "";
    const part = url.pathname.match(/\/place\/([^/]+)/)?.[1];
    return (
      url.searchParams.get("query") ||
      url.searchParams.get("q") ||
      (part ? decodeURIComponent(part).replace(/\+/g, " ") : "")
    ).slice(0, 150);
  } catch {
    return "";
  }
}
export function km(a: [number, number], b: [number, number]) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((a[0] - b[0]) * rad) / 2) ** 2 +
    Math.cos(a[0] * rad) *
      Math.cos(b[0] * rad) *
      Math.sin(((a[1] - b[1]) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function rankGuide(
  guide: PlaceSummary[],
  saved: SavedPlaceRead[],
  plans: Plan[],
  budget: number,
  minutes: number,
  area: string,
  preferences?: Preferences,
) {
  // Smoothed categorical preference model. Visits carry more weight than saves.
  const count = new Map<string, number>();
  for (const category of preferences?.preferred_categories ?? [])
    count.set(category, 4);
  const visited = new Set(
    plans
      .filter((p) => p.state === "completed")
      .flatMap((p) => p.stops.map((s) => s.place_id).filter(Boolean)),
  );
  for (const p of saved)
    count.set(
      p.category,
      (count.get(p.category) ?? 1) + (visited.has(p.place_id) ? 3 : 1),
    );
  return guide
    .filter((p) => {
      const [price, time] = estimates[p.provider_place_id] ?? [0, 0];
      return (
        (budget < 0 || price <= budget) &&
        (!minutes || time <= minutes) &&
        (!area ||
          [p.area, p.city]
            .join(" ")
            .toLowerCase()
            .includes(area.toLowerCase().trim()))
      );
    })
    .map((place) => ({
      place,
      weight:
        ((count.get(place.category) ?? 1) + affinity(place, saved, plans)) *
        (visited.has(place.place_id) ? 0.15 : 1),
    }))
    .sort((a, b) => b.weight - a.weight);
}

export type Preferences = {
  budget_max: number | null;
  preferred_categories: DiscoveryCategory[];
};
export function consensus(replies: ResponseData[]) {
  const slots = new Map<number, number>();
  for (const reply of replies) {
    for (const time of new Set((reply.slots ?? []).map((t) => Date.parse(t))))
      slots.set(time, (slots.get(time) ?? 0) + 1);
  }
  const limits = replies.flatMap((r) => (r.limit == null ? [] : [r.limit]));
  return {
    slots: [...slots.entries()].sort(([a, x], [b, y]) => y - x || a - b),
    limit: limits.length ? Math.min(...limits) : null,
  };
}

// Use saved and voted-for examples to find similar outings locally.
export function affinity(
  p: PlaceSummary,
  saved: SavedPlaceRead[],
  plans: Plan[],
) {
  const examples = saved
    .map((s) => {
      const place = s.provider_data;
      const distance =
        p.latitude != null &&
        p.longitude != null &&
        place?.latitude != null &&
        place.longitude != null
          ? km([p.latitude, p.longitude], [place.latitude, place.longitude])
          : Infinity;
      const similarity =
        (p.category === s.category ? 1 : 0) + 1 / (1 + distance / 5);
      const support = plans
        .filter((plan) =>
          plan.stops.some((stop) => stop.place_id === s.place_id),
        )
        .reduce(
          (sum, plan) =>
            sum +
            Object.values(plan.contributions).filter(
              (r) => r.vote || r.rsvp === "going",
            ).length,
          0,
        );
      return { similarity, support };
    })
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 3);
  return examples.reduce(
    (sum, e) => sum + e.similarity * (1 + Math.log1p(e.support)),
    0,
  );
}

export function dayPlan(
  ranked: ReturnType<typeof rankGuide>,
  budget: number,
  minutes: number,
  ride: boolean,
) {
  let money = budget < 0 ? Infinity : budget,
    remaining = minutes || Infinity;
  const picks: PlaceSummary[] = [];
  while (picks.length < 3) {
    const last = picks.at(-1);
    const available = ranked
      .flatMap(({ place, weight }) => {
        if (picks.some((p) => p.category === place.category)) return [];
        const [cost, time] = estimates[place.provider_place_id] ?? [0, 0];
        const distance = last
          ? km(
              [last.latitude!, last.longitude!],
              [place.latitude!, place.longitude!],
            )
          : 0;
        const duration = time + Math.ceil(distance * 2);
        if (cost > money || duration > remaining) return [];
        const score =
          (weight + (ride && place.category === "ride_destinations" ? 12 : 0)) /
          (1 + distance / 10);
        return [{ place, cost, duration, score }];
      })
      .sort((a, b) => b.score - a.score);
    const best = available[0];
    if (!best) break;
    picks.push(best.place);
    money -= best.cost;
    remaining -= best.duration;
  }
  return picks;
}

export function parseShare(text: string) {
  const url = text.match(/https?:\/\/[^\s]+/i)?.[0] ?? "";
  const caption = text.replace(url, "").trim();
  const tag = caption.match(/📍\s*([^\n#]+)/u)?.[1];
  return {
    url,
    name: (importedName(url) || tag || caption.split("\n")[0] || "")
      .trim()
      .slice(0, 150),
  };
}
