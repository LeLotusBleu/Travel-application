// NAVITIME Route (Totalnavi) client. Server-side only: the RapidAPI key must never reach the browser.
// This is a timetable-based route search for a given departure time, not live delay data.

export const MONTHLY_QUOTA = 500; // free "Basic" plan hard limit
export const SOFT_LIMIT = 450; // we refuse new calls past this so the plan is never exhausted

export type LatLng = { lat: number; lng: number };

export type RouteRequest = {
  start: LatLng;
  goal: LatLng;
  /** Local departure time at the start point, e.g. 2027-03-15T10:00:00 (no offset). */
  startTime: string;
  limit?: number; // 1..10 routes
  order?: "time" | "fare" | "transit" | "walk_distance" | "total_distance";
};

export class NavitimeError extends Error {
  constructor(
    message: string,
    public status: number = 502,
  ) {
    super(message);
  }
}

const fmt = (n: number) => n.toFixed(6);

export function buildRouteQuery(req: RouteRequest): URLSearchParams {
  const q = new URLSearchParams();
  q.set("start", `${fmt(req.start.lat)},${fmt(req.start.lng)}`);
  q.set("goal", `${fmt(req.goal.lat)},${fmt(req.goal.lng)}`);
  q.set("start_time", normaliseLocalTime(req.startTime));
  q.set("limit", String(Math.min(10, Math.max(1, req.limit ?? 3))));
  if (req.order) q.set("order", req.order);
  return q;
}

/** Accepts ISO strings with an offset or without, and returns YYYY-MM-DDTHH:MM:SS (local time as written). */
export function normaliseLocalTime(input: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(input);
  if (!m) throw new NavitimeError(`start time "${input}" is not a valid date-time`, 400);
  return `${m[1]}T${m[2]}:${m[3]}:${m[4] ?? "00"}`;
}

/** Cache key: same places and the same 15-minute window reuse one stored response. */
export function cacheKeyFor(req: RouteRequest): string {
  const t = normaliseLocalTime(req.startTime);
  const [date, time] = t.split("T");
  const [hh, mm] = time.split(":").map(Number);
  const bucket = `${String(hh).padStart(2, "0")}:${String(Math.floor(mm / 15) * 15).padStart(2, "0")}`;
  const p = (c: LatLng) => `${c.lat.toFixed(5)},${c.lng.toFixed(5)}`;
  return [p(req.start), p(req.goal), `${date}T${bucket}`, req.limit ?? 3, req.order ?? "-"].join("|");
}

export type QuotaState = { used: number; limit: number; remaining: number; blocked: boolean };

export function quotaState(used: number): QuotaState {
  return { used, limit: MONTHLY_QUOTA, remaining: Math.max(0, MONTHLY_QUOTA - used), blocked: used >= SOFT_LIMIT };
}

// --------------------------------------------------------------- calling it
export type FetchLike = (url: string, init: { headers: Record<string, string> }) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  text(): Promise<string>;
}>;

export function navitimeConfig(env: Record<string, string | undefined> = process.env) {
  return {
    key: env.RAPIDAPI_KEY,
    host: env.RAPIDAPI_HOST || "navitime-route-totalnavi.p.rapidapi.com",
    mock: env.NAVITIME_MOCK === "true",
  };
}

export async function fetchRoute(
  req: RouteRequest,
  opts: { key: string; host: string; fetchImpl?: FetchLike },
): Promise<unknown> {
  const url = `https://${opts.host}/route_transit?${buildRouteQuery(req).toString()}`;
  const f = opts.fetchImpl ?? (fetch as unknown as FetchLike);
  const res = await f(url, { headers: { "x-rapidapi-key": opts.key, "x-rapidapi-host": opts.host } });
  if (!res.ok) {
    const body = (await res.text()).slice(0, 300);
    if (res.status === 429) throw new NavitimeError("NAVITIME rate or monthly limit reached", 429);
    if (res.status === 403 || res.status === 401) throw new NavitimeError("RapidAPI rejected the key or the subscription is missing", 502);
    throw new NavitimeError(`NAVITIME returned ${res.status}: ${body}`, 502);
  }
  return res.json();
}

// ------------------------------------------------------ response -> UI shape
export type RouteLeg = {
  mode: string; // walk, local_train, superexpress_train, ...
  lineName: string | null;
  from: string | null;
  to: string | null;
  fromTime: string | null;
  toTime: string | null;
  minutes: number | null;
  distanceM: number | null;
  /** Coordinates of the points on either side of this leg, when the API provides them. */
  fromCoord: LatLng | null;
  toCoord: LatLng | null;
};

export type RouteOption = {
  departs: string | null;
  arrives: string | null;
  minutes: number | null;
  transfers: number | null;
  walkDistanceM: number | null;
  fareYen: number | null; // lowest total ticket price
  fareYenIc: number | null;
  legs: RouteLeg[];
};

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);

/** NAVITIME point sections carry `coord: { lat, lon }`; tolerate `lng` too. */
export function readCoord(section: unknown): LatLng | null {
  const c = (section as Json | undefined)?.coord;
  const lat = num(c?.lat);
  const lng = num(c?.lon ?? c?.lng);
  return lat !== null && lng !== null ? { lat, lng } : null;
}

export function summariseRoutes(response: unknown): RouteOption[] {
  const items: Json[] = Array.isArray((response as Json)?.items) ? (response as Json).items : [];
  return items.map((item) => {
    const move: Json = item?.summary?.move ?? {};
    const sections: Json[] = Array.isArray(item?.sections) ? item.sections : [];
    const legs: RouteLeg[] = [];
    sections.forEach((s, idx) => {
      if (s?.type !== "move") return;
      legs.push({
        mode: str(s.move) ?? "unknown",
        lineName: str(s.line_name),
        from: str(sections[idx - 1]?.name),
        to: str(sections[idx + 1]?.name),
        fromTime: str(s.from_time),
        toTime: str(s.to_time),
        minutes: num(s.time),
        distanceM: num(s.distance),
        fromCoord: readCoord(sections[idx - 1]),
        toCoord: readCoord(sections[idx + 1]),
      });
    });
    return {
      departs: str(move.from_time),
      arrives: str(move.to_time),
      minutes: num(move.time),
      transfers: num(move.transit_count),
      walkDistanceM: num(move.walk_distance),
      fareYen: num(move.reference_fare?.lowest_total_ticket),
      fareYenIc: num(move.reference_fare?.lowest_total_ic),
      legs,
    };
  });
}
