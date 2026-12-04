"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import type { DayView, MemberView, PlaceView, RouteResult, StopView, TripView } from "./types";
import { colourFor, MODE_LEGEND, type MapRoute, type MapStop } from "./MapView";
import { ModalSheet } from "./ModalSheet";
import { shrink } from "./AiAssistant";
import { useAiRun } from "./ai/useAiRun";
import type { ReceiptItem } from "@/lib/ai/schemas";
import { NearbyEat } from "./NearbyEat";

function EatIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 2.5v6M3.5 2.5v4a2.5 2.5 0 0 0 5 0v-4M6 8.5v9M14.5 17.5v-15c-2 1-3 3.5-3 6.5h3" />
    </svg>
  );
}
import type { RouteLeg, RouteOption } from "@/lib/navitime";
import { formatMoney } from "@/lib/money";
import { toLocalHm, toLocalIso } from "@/lib/time";

// The Maps API touches `window`, so it is loaded in the browser only.
const MapView = dynamic(() => import("./MapView").then((m) => m.MapView), {
  ssr: false,
  loading: () => <div className="h-[22rem] animate-pulse rounded-xl border border-rule bg-panel lg:h-[32rem]" />,
});

type CallResult<T = Record<string, unknown>> = { ok: boolean; status: number; data: T & { error?: string } };

async function call<T = Record<string, unknown>>(method: string, url: string, body?: unknown): Promise<CallResult<T>> {
  const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

type Run = (p: Promise<CallResult>) => Promise<boolean>;

const field = "min-h-11 rounded-lg border border-rule bg-panel px-3 text-base text-ink placeholder:text-ink-soft/70";
const btn = "inline-flex min-h-11 items-center justify-center rounded-lg border border-rule bg-panel px-3 py-2 text-left text-sm font-semibold text-ink hover:border-ink-soft disabled:opacity-40";
const btnPrimary = "inline-flex min-h-11 items-center justify-center rounded-lg bg-ink px-4 text-sm font-semibold text-white hover:bg-sign-deep disabled:opacity-40";

type RouteState = { result: RouteResult; selected: number };
type RouteStore = Record<string, RouteState>;
const pairKey = (fromId: string, toId: string) => `${fromId}>${toId}`;
/** Prefer the fastest option that uses public transport; fall back to the first (e.g. walk-only) option. */
const defaultRouteIndex = (routes: RouteOption[]) => Math.max(0, routes.findIndex((r) => r.legs.some((l) => l.mode !== "walk")));

function dayLabel(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  return {
    weekday: d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }),
    short: d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
    long: d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
  };
}

/** Calendar date (yyyy-mm-dd) of an instant in the trip's timezone. */
function dateInZone(now: Date, timeZone: string) {
  return now.toLocaleDateString("en-CA", { timeZone });
}

const MODE_NAME: Record<string, string> = {
  walk: "Walk",
  local_train: "Train",
  rapid_train: "Train",
  express_train: "Express",
  ultraexpress_train: "Limited express",
  superexpress_train: "Shinkansen",
  sleeper_ultraexpress: "Sleeper",
  ordinary_bus: "Bus",
  highway_bus: "Bus",
  ship: "Ferry",
  plane: "Flight",
};
const modeName = (mode: string) => MODE_NAME[mode] ?? mode.replace(/_/g, " ");

function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const first = setTimeout(() => setNow(new Date()), 0);
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  return now;
}

function useIsDesktop() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return desktop;
}

export function ItineraryView({ trip, days, places, members }: { trip: TripView; days: DayView[]; places: PlaceView[]; members: MemberView[] }) {
  const router = useRouter();
  const now = useNow();
  const isDesktop = useIsDesktop();
  const [error, setError] = useState<string | null>(null);
  // Open on today when the trip is running; otherwise on the first day.
  const [activeDayId, setActiveDayId] = useState(() => {
    const today = dateInZone(new Date(), trip.timezone);
    return (days.find((d) => d.date === today) ?? days[0])?.id ?? "";
  });
  const [activeStopId, setActiveStopId] = useState<string | null>(null);
  const [routes, setRoutes] = useState<RouteStore>({});
  const [mapOpen, setMapOpen] = useState(false);
  const [eatOpen, setEatOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [pinStopId, setPinStopId] = useState<string | null>(null);

  const run: Run = async (p) => {
    const r = await p;
    if (!r.ok) setError(r.data.error ?? `Request failed (${r.status})`);
    else {
      setError(null);
      router.refresh();
    }
    return r.ok;
  };

  const dayIndex = Math.max(0, days.findIndex((d) => d.id === activeDayId));
  const day = days[dayIndex];
  const todayDate = now ? dateInZone(now, trip.timezone) : null;
  const isToday = Boolean(day && todayDate === day.date);

  // "Next" is the first stop that has not started yet, on today's page only.
  const nextStopId = useMemo(() => {
    if (!day || !isToday || !now) return null;
    return day.stops.find((s) => s.plannedStart && new Date(s.plannedStart).getTime() > now.getTime())?.id ?? null;
  }, [day, isToday, now]);

  // On today's page, bring the Next stop into the first screen once, so "where next" is answered on open.
  const scrolledToNext = useRef(false);
  useEffect(() => {
    if (!nextStopId || scrolledToNext.current) return;
    scrolledToNext.current = true;
    document.querySelector('[data-next="true"]')?.scrollIntoView({ block: "start" });
  }, [nextStopId]);

  // Until the traveller shares their location, "Eat nearby" searches around this day's first stop that has a pin.
  const eatStop = useMemo(() => {
    const s = (day?.stops ?? []).find((x) => x.place.lat !== null && x.place.lng !== null);
    return s ? { lat: s.place.lat as number, lng: s.place.lng as number, label: s.place.name } : null;
  }, [day]);

  const mapStops = useMemo<MapStop[]>(
    () =>
      (day?.stops ?? []).flatMap((s, i) => (s.place.lat !== null && s.place.lng !== null ? [{ id: s.id, name: s.place.name, lat: s.place.lat, lng: s.place.lng, order: i + 1 }] : [])),
    [day],
  );

  const mapRoutes = useMemo<MapRoute[]>(() => {
    if (!day) return [];
    const out: MapRoute[] = [];
    for (let i = 1; i < day.stops.length; i++) {
      const a = day.stops[i - 1], b = day.stops[i];
      const st = routes[pairKey(a.id, b.id)];
      const opt = st?.result.routes[st.selected];
      if (!opt || a.place.lat === null || b.place.lat === null) continue;
      // The first and last points of a journey are our own stops, so anchor them there.
      const legs = opt.legs.map((l, k) => ({
        ...l,
        fromCoord: k === 0 ? l.fromCoord ?? { lat: a.place.lat!, lng: a.place.lng! } : l.fromCoord,
        toCoord: k === opt.legs.length - 1 ? l.toCoord ?? { lat: b.place.lat!, lng: b.place.lng! } : l.toCoord,
      }));
      out.push({ fromId: a.id, toId: b.id, route: { ...opt, legs } });
    }
    return out;
  }, [day, routes]);

  if (days.length === 0) return <p className="text-base text-ink-soft">This trip has no days yet. Import an itinerary from the trips page to get started.</p>;

  const mapBlock =
    mapStops.length > 0 ? (
      <MapView stops={mapStops} routes={mapRoutes} activeStopId={activeStopId} mapClassName={isDesktop ? "h-[32rem]" : "h-[46dvh]"} />
    ) : (
      <div className="rounded-xl border border-dashed border-rule p-6 text-base text-ink-soft">Add a pin to this day&apos;s places (Edit place) to see them on the map.</div>
    );

  return (
    <div className="space-y-5 pb-24 lg:pb-0">
      {error && (
        <p role="alert" className="sticky top-16 z-30 rounded-lg border border-alert bg-white p-3 text-base font-medium text-alert shadow-md">
          {error}
        </p>
      )}

      <DayStrip days={days} activeId={day.id} todayDate={todayDate} onPick={(id) => { setActiveDayId(id); setActiveStopId(null); }} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section id="day-panel" role="tabpanel" aria-label={`Day ${dayIndex + 1}`} className="space-y-4">
          <header>
            <h2 className="text-xl font-semibold tracking-tight text-balance">
              Day {dayIndex + 1}
              {day.title ? ` · ${day.title}` : ""}
            </h2>
            <p className="text-base text-ink-soft">
              {dayLabel(day.date).weekday} {dayLabel(day.date).short}
              {day.city ? ` · ${day.city}` : ""}
            </p>
            {day.notes && <p className="mt-1 max-w-prose text-base text-ink-soft">{day.notes}</p>}
          </header>

          <ol className="m-0 list-none p-0">
            {day.stops.map((stop, i) => (
              <li key={stop.id} data-next={stop.id === nextStopId ? "true" : undefined} className="scroll-mt-20">
                {i > 0 && (
                  <LegRow
                    trip={trip}
                    from={day.stops[i - 1]}
                    to={stop}
                    dayDate={day.date}
                    state={routes[pairKey(day.stops[i - 1].id, stop.id)]}
                    onState={(s) => setRoutes((r) => ({ ...r, [pairKey(day.stops[i - 1].id, stop.id)]: s }))}
                  />
                )}
                <StopRow
                  trip={trip}
                  stop={stop}
                  index={i}
                  count={day.stops.length}
                  members={members}
                  run={run}
                  selected={activeStopId === stop.id}
                  next={nextStopId === stop.id}
                  onSelect={() => setActiveStopId(stop.id)}
                  onShowMap={() => setPinStopId(stop.id)}
                />
              </li>
            ))}
            {day.stops.length === 0 && <li className="rounded-xl border border-dashed border-rule p-4 text-base text-ink-soft">No stops yet for this day. Add one below.</li>}
          </ol>

          {/* Adding places is occasional, so it stays out of the way until asked for. */}
          <button className={btn} onClick={() => setAddOpen((v) => !v)} aria-expanded={addOpen} aria-controls="add-places">
            {addOpen ? "Hide add places" : "Add places"}
          </button>
          {addOpen && (
            <div id="add-places" className="space-y-5">
              <AddStop tripId={trip.id} dayId={day.id} places={places} run={run} />
              <AddPlaceForm tripId={trip.id} days={days} run={run} />
            </div>
          )}
        </section>

        {isDesktop && (
          <div className="relative">
            <div className="sticky top-20 space-y-3">
              <button className={`${btn} gap-2`} onClick={() => setEatOpen(true)} aria-haspopup="dialog">
                <EatIcon />
                Eat nearby
              </button>
              {mapBlock}
            </div>
          </div>
        )}
      </div>

      <p className="max-w-prose text-sm text-ink-soft">
        Routes are timetable searches for the planned departure time, not live delays. Saved results are reused; each fresh lookup uses one of the free plan&apos;s 500 monthly calls.
      </p>
      <PinSheet stop={day.stops.find((s) => s.id === pinStopId) ?? null} onClose={() => setPinStopId(null)} />
      <NearbyEat open={eatOpen} onClose={() => setEatOpen(false)} presetOrigin={eatStop} />

      {!isDesktop && (
        <>
          <div className="fixed inset-x-0 bottom-0 z-40 border-t border-rule bg-panel/95 px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm">
            <div className="flex gap-2">
              <button className={`${btnPrimary} min-w-0 flex-1`} onClick={() => setMapOpen(true)} aria-haspopup="dialog">
                Map
              </button>
              <button className={`${btn} min-w-0 flex-1 gap-2`} onClick={() => setEatOpen(true)} aria-haspopup="dialog">
                <EatIcon />
                Eat nearby
              </button>
            </div>
          </div>
          {mapOpen && (
            <ModalSheet
              label={`Map for day ${dayIndex + 1}`}
              onClose={() => setMapOpen(false)}
              className="rounded-t-2xl p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(15,27,42,0.2)]"
            >
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-base font-semibold">Day {dayIndex + 1} map</h3>
                <button className={btn} onClick={() => setMapOpen(false)} autoFocus>
                  Close
                </button>
              </div>
              {mapBlock}
            </ModalSheet>
          )}
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ day strip
function DayStrip({ days, activeId, todayDate, onPick }: { days: DayView[]; activeId: string; todayDate: string | null; onPick: (id: string) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndex = days.findIndex((d) => d.id === activeId);

  function onKeyDown(e: React.KeyboardEvent) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (activeIndex + step + days.length) % days.length;
    onPick(days[next].id);
    refs.current[next]?.focus();
  }

  // Keep the active day in view in the scroller.
  useEffect(() => {
    refs.current[activeIndex]?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [activeIndex]);

  return (
    <div role="tablist" aria-label="Days" onKeyDown={onKeyDown} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {days.map((d, i) => {
        const l = dayLabel(d.date);
        const active = d.id === activeId;
        const today = d.date === todayDate;
        return (
          <button
            key={d.id}
            ref={(el) => { refs.current[i] = el; }}
            role="tab"
            id={`day-tab-${d.id}`}
            aria-selected={active}
            aria-controls="day-panel"
            tabIndex={active ? 0 : -1}
            onClick={() => onPick(d.id)}
            className={`min-h-14 shrink-0 rounded-xl border-2 px-3 py-1.5 text-left ${active ? "border-ink bg-ink text-white" : "border-rule bg-panel text-ink hover:border-ink-soft"}`}
          >
            <span className="flex items-center gap-1.5 text-sm font-semibold">
              Day {i + 1}
              {today && <span className="rounded bg-signal px-1.5 text-xs font-bold text-ink">Today</span>}
            </span>
            <span className={`block text-sm ${active ? "text-white/85" : "text-ink-soft"}`}>
              {l.weekday} {l.short}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ stop row
function StopRow({ trip, stop, index, count, members, run, selected, next, onSelect, onShowMap }: { trip: TripView; stop: StopView; index: number; count: number; members: MemberView[]; run: Run; selected: boolean; next: boolean; onSelect: () => void; onShowMap: () => void }) {
  const [panel, setPanel] = useState<null | "spend" | "more" | "edit">(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const time = toLocalHm(stop.plannedStart, trip.timezone);
  const base = `/api/trips/${trip.id}/stops/${stop.id}`;
  const canRoute = stop.place.lat !== null;

  useEffect(() => {
    if (!confirmRemove) return;
    const t = setTimeout(() => setConfirmRemove(false), 4000);
    return () => clearTimeout(t);
  }, [confirmRemove]);


  return (
    <div className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-3">
      <div className="relative flex justify-center">
        <span aria-hidden="true" className="absolute inset-y-0 w-1.5 bg-rule" style={{ top: index === 0 ? "1.25rem" : 0, bottom: index === count - 1 ? "calc(100% - 1.25rem)" : 0 }} />
        <button
          type="button"
          onClick={onSelect}
          aria-label={`Stop ${index + 1}, ${stop.place.name}`}
          aria-current={selected ? "true" : undefined}
          className={`relative z-10 mt-1 flex size-11 shrink-0 items-center justify-center rounded-full border-[4px] text-base font-bold ${next ? "border-ink bg-signal text-ink" : selected ? "border-sign bg-sign text-white" : "border-ink bg-panel text-ink"}`}
        >
          {index + 1}
        </button>
      </div>

      <div className={`my-1 min-w-0 rounded-xl p-3 ${next ? "bg-signal text-ink" : "bg-panel"} ${selected ? "ring-2 ring-sign" : "border border-rule"}`}>
        <div className="flex items-baseline justify-between gap-3">
          <div className="min-w-0">
            <p className="text-lg font-semibold leading-snug">
              {time && <span className="mr-2 tabular-nums">{time}</span>}
              {stop.place.name}
              {next && <span className="ml-2 rounded bg-ink px-1.5 py-0.5 align-middle text-xs font-bold text-signal">Next</span>}
            </p>
            {stop.place.nameJa && (
              <p lang="ja" className={`text-base ${next ? "text-ink" : "text-ink-soft"}`}>
                {stop.place.nameJa}
              </p>
            )}
          </div>
          {stop.spentBase > 0 && <p className="shrink-0 text-base font-semibold tabular-nums">{formatMoney(stop.spentBase, trip.baseCurrency)}</p>}
        </div>

        {stop.note && <p className={`mt-1 max-w-prose text-base ${next ? "text-ink" : "text-ink-soft"}`}>{stop.note}</p>}
        <p className={`mt-1 flex flex-wrap items-center gap-x-2 text-sm capitalize ${next ? "text-ink" : "text-ink-soft"}`}>
          {canRoute ? (
            <button
              type="button"
              onClick={onShowMap}
              aria-haspopup="dialog"
              aria-label={`Show ${stop.place.name} on a map`}
              className="-ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1 font-semibold capitalize underline decoration-dotted underline-offset-4 hover:text-ink"
            >
              <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
                <path d="M8 14.5s4.5-4.2 4.5-7.8a4.5 4.5 0 1 0-9 0c0 3.6 4.5 7.8 4.5 7.8Z" />
                <circle cx="8" cy="6.7" r="1.6" />
              </svg>
              {stop.place.kind}
            </button>
          ) : (
            <>
              <span>{stop.place.kind}</span>
              <span className="normal-case font-semibold text-alert">no pin yet</span>
            </>
          )}
          {[stop.fixed ? "fixed" : null, stop.optional ? "optional" : null].filter(Boolean).map((f) => (
            <span key={f}>· {f}</span>
          ))}
        </p>

        <div className="mt-1 flex flex-wrap gap-2">
          <button className={next ? btnPrimary : `${btn} text-ink-soft`} onClick={() => setPanel(panel === "spend" ? null : "spend")} aria-expanded={panel === "spend"}>
            Add spend
          </button>
          <button className={btn} onClick={() => setPanel(panel === "more" || panel === "edit" ? null : "more")} aria-expanded={panel === "more" || panel === "edit"} aria-label={`More actions for ${stop.place.name}`}>
            More
          </button>
        </div>

        {panel === "more" && (
          <div className="mt-2 flex flex-wrap gap-2 border-t border-rule pt-2">
            <button className={btn} onClick={() => setPanel("edit")}>
              Edit place
            </button>
            <button className={btn} disabled={index === 0} onClick={() => run(call("PATCH", base, { move: "up" }))}>
              Move earlier
            </button>
            <button className={btn} disabled={index === count - 1} onClick={() => run(call("PATCH", base, { move: "down" }))}>
              Move later
            </button>
            <button
              className={`${btn} ${confirmRemove ? "border-alert text-alert" : ""}`}
              onClick={() => {
                if (!confirmRemove) return setConfirmRemove(true);
                setConfirmRemove(false);
                run(call("DELETE", base));
              }}
            >
              {confirmRemove ? "Tap again to remove" : "Remove from day"}
            </button>
          </div>
        )}
        {panel === "spend" && <SpendForm trip={trip} stop={stop} members={members} run={run} onDone={() => setPanel(null)} />}
        {panel === "edit" && <EditStop trip={trip} stop={stop} run={run} onDone={() => setPanel(null)} />}
      </div>
    </div>
  );
}

function EditStop({ trip, stop, run, onDone }: { trip: TripView; stop: StopView; run: Run; onDone: () => void }) {
  const [nameJa, setNameJa] = useState(stop.place.nameJa ?? "");
  const [lat, setLat] = useState(stop.place.lat?.toString() ?? "");
  const [lng, setLng] = useState(stop.place.lng?.toString() ?? "");
  const [time, setTime] = useState((stop.plannedStart && toLocalIso(stop.plannedStart, trip.timezone)?.slice(0, 16)) || "");
  const [msg, setMsg] = useState<string | null>(null);

  async function save() {
    const coordsChanged = lat !== (stop.place.lat?.toString() ?? "") || lng !== (stop.place.lng?.toString() ?? "");
    const jaChanged = nameJa.trim() !== (stop.place.nameJa ?? "");
    const patch: Record<string, unknown> = {};
    if (coordsChanged) {
      const la = Number(lat), lo = Number(lng);
      if (!Number.isFinite(la) || !Number.isFinite(lo) || lat.trim() === "" || lng.trim() === "") return setMsg("Enter both latitude and longitude as numbers.");
      patch.lat = la;
      patch.lng = lo;
    }
    if (jaChanged) patch.nameJa = nameJa.trim() || null;
    if (Object.keys(patch).length > 0 && !(await run(call("PATCH", `/api/trips/${trip.id}/places/${stop.place.id}`, patch)))) return;
    if (!(await run(call("PATCH", `/api/trips/${trip.id}/stops/${stop.id}`, { plannedStart: time || null })))) return;
    onDone();
  }

  return (
    <div className="mt-2 grid gap-3 border-t border-rule pt-3 text-base sm:grid-cols-2">
      <label className="sm:col-span-2">
        Japanese name <span className="text-ink-soft">(shown under the English name)</span>
        <input lang="ja" className={`${field} mt-1 w-full`} value={nameJa} onChange={(e) => setNameJa(e.target.value)} placeholder="例：長崎駅" />
      </label>
      <label>
        Latitude
        <input className={`${field} mt-1 w-full`} value={lat} onChange={(e) => setLat(e.target.value)} inputMode="decimal" />
      </label>
      <label>
        Longitude
        <input className={`${field} mt-1 w-full`} value={lng} onChange={(e) => setLng(e.target.value)} inputMode="decimal" />
      </label>
      <label className="sm:col-span-2">
        Planned time (local)
        <input type="datetime-local" className={`${field} mt-1 w-full`} value={time} onChange={(e) => setTime(e.target.value)} />
      </label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button className={btnPrimary} onClick={save}>
          Save
        </button>
        <button className={btn} onClick={onDone}>
          Cancel
        </button>
        {msg && <span role="alert" className="font-medium text-alert">{msg}</span>}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------- spending
const CATS = ["food", "shopping", "activity", "transport", "other"] as const;

function SpendForm({ trip, stop, members, run, onDone }: { trip: TripView; stop: StopView; members: MemberView[]; run: Run; onDone: () => void }) {
  const [category, setCategory] = useState<(typeof CATS)[number]>("food");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState(trip.fx?.from ?? trip.baseCurrency);
  const [fxRate, setFxRate] = useState("");
  const [paidBy, setPaidBy] = useState(members.find((m) => m.isMe)?.id ?? members[0]?.id ?? "");
  // Default to a spend for the payer alone; splitting with others is a deliberate choice.
  const [shared, setShared] = useState(false);
  const [among, setAmong] = useState<string[]>(members.map((m) => m.id));
  const [msg, setMsg] = useState<string | null>(null);
  const needsRate = currency.toUpperCase() !== trip.baseCurrency && currency.toUpperCase() !== trip.fx?.from;

  // Scan a receipt: AI reads the photo and only prefills the form; the traveller still presses Save.
  const cameraRef = useRef<HTMLInputElement>(null);
  const scan = useAiRun<ReceiptItem>((item) => {
    if (item.merchant) setDescription(item.merchant);
    setCategory((CATS as readonly string[]).includes(item.category) ? (item.category as (typeof CATS)[number]) : "other");
    if (item.amount !== null && item.amount > 0) setAmount(String(item.amount));
    if (item.currency) setCurrency(item.currency.toUpperCase());
    setMsg(item.amount === null ? "Couldn't read a total from that receipt. Enter the amount yourself." : null);
  });
  const scanning = scan.state.phase === "running";

  async function scanReceipt(file: File | undefined) {
    if (!file) return;
    try {
      const body = new FormData();
      body.append("image", await shrink(file));
      setMsg(null);
      await scan.start(`/api/trips/${trip.id}/ai/receipt`, body);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not process that photo.");
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(amount);
    if (!(n > 0)) return setMsg("Enter an amount greater than zero.");
    if (shared && among.length === 0) return setMsg("Pick at least one person to split between.");
    const body = {
      description: description.trim() || `${category} at ${stop.place.name}`,
      category,
      amount: n,
      currency: currency.toUpperCase(),
      fxRate: needsRate ? Number(fxRate) : undefined,
      placeId: stop.place.id,
      paidBy,
      split: { mode: "equal", members: (shared ? among : [paidBy]).map((memberId) => ({ memberId })) },
    };
    if (needsRate && !(body.fxRate! > 0)) return setMsg(`Enter the exchange rate: 1 ${body.currency} = ? ${trip.baseCurrency}`);
    if (await run(call("POST", `/api/trips/${trip.id}/transactions`, body))) onDone();
  }

  return (
    <form onSubmit={submit} className="mt-2 space-y-3 border-t border-rule pt-3 text-base">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={btn} disabled={scanning} onClick={() => cameraRef.current?.click()}>
          {scanning ? "Reading receipt…" : "Scan receipt"}
        </button>
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-label="Receipt photo" onChange={(e) => { void scanReceipt(e.target.files?.[0]); e.target.value = ""; }} />
        {scan.state.phase === "error" && <span role="alert" className="font-medium text-alert">{scan.state.error}</span>}
        {scan.state.phase === "done" && scan.state.items.length === 0 && <span role="alert" className="font-medium text-alert">That doesn&apos;t look like a receipt. Try a clearer photo.</span>}
        {scan.state.phase === "done" && scan.state.items.length > 0 && <span role="status" className="text-ink-soft">Filled in from your receipt. Check it, then save.</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        <input className={`${field} w-32`} placeholder="Amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount" autoFocus />
        <input className={`${field} w-24 uppercase`} maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value)} aria-label="Currency" />
        <select className={field} value={category} onChange={(e) => setCategory(e.target.value as (typeof CATS)[number])} aria-label="Category">
          {CATS.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <input className={`${field} min-w-0 flex-1 basis-48`} placeholder="What was it? (optional)" value={description} onChange={(e) => setDescription(e.target.value)} aria-label="Description" />
        {needsRate && <input className={`${field} w-44`} placeholder={`1 ${currency.toUpperCase()} = ? ${trip.baseCurrency}`} inputMode="decimal" value={fxRate} onChange={(e) => setFxRate(e.target.value)} aria-label="Exchange rate" />}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-2">
          Paid by
          <select className={field} value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        {members.length > 1 && (
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" className="size-5" checked={shared} onChange={(e) => setShared(e.target.checked)} />
            Split with others
          </label>
        )}
        {shared && (
          <>
            <span>Split equally between:</span>
            {members.map((m) => (
              <label key={m.id} className="flex min-h-11 items-center gap-2">
                <input type="checkbox" className="size-5" checked={among.includes(m.id)} onChange={(e) => setAmong(e.target.checked ? [...among, m.id] : among.filter((x) => x !== m.id))} />
                {m.label}
              </label>
            ))}
          </>
        )}
      </div>
      <div className="flex items-center gap-3">
        <button className={btnPrimary}>Save spend</button>
        <button type="button" className={btn} onClick={onDone}>
          Cancel
        </button>
        {msg && <span role="alert" className="font-medium text-alert">{msg}</span>}
      </div>
    </form>
  );
}

/** A pop-up map showing a single place's pin. */
function PinSheet({ stop, onClose }: { stop: StopView | null; onClose: () => void }) {
  if (!stop || stop.place.lat === null || stop.place.lng === null) return null;
  const pin: MapStop = { id: stop.id, name: stop.place.name, lat: stop.place.lat, lng: stop.place.lng, order: 1 };
  return (
    <ModalSheet
      label={`Map of ${stop.place.name}`}
      onClose={onClose}
      className="rounded-t-2xl p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(15,27,42,0.2)] lg:max-w-lg lg:rounded-2xl"
    >
      <div className="mb-2 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold">{stop.place.name}</h3>
          {stop.place.nameJa && (
            <p lang="ja" className="text-base text-ink-soft">
              {stop.place.nameJa}
            </p>
          )}
        </div>
        <button className={btn} onClick={onClose} autoFocus>
          Close
        </button>
      </div>
      <MapView stops={[pin]} routes={[]} activeStopId={stop.id} mapClassName="h-[50dvh] lg:h-[24rem]" />
    </ModalSheet>
  );
}

// -------------------------------------------------------------------- routes
/** A vertical stack of coloured segments, one per leg, sized by minutes: the "line" between two stops. */
function LegRail({ legs }: { legs: RouteLeg[] | null }) {
  if (!legs || legs.length === 0) {
    return <span className="block w-1.5 self-stretch" style={{ background: "repeating-linear-gradient(to bottom, var(--color-rule) 0 6px, transparent 6px 12px)" }} />;
  }
  return (
    <span className="flex w-1.5 flex-col self-stretch" aria-hidden="true">
      {legs.map((l, i) => {
        const colour = colourFor(l.mode);
        return (
          <span
            key={i}
            className="block min-h-3"
            style={{
              flexGrow: Math.max(l.minutes ?? 1, 1),
              background: l.mode === "walk" ? `repeating-linear-gradient(to bottom, ${colour} 0 5px, transparent 5px 10px)` : colour,
            }}
          />
        );
      })}
    </span>
  );
}

/** One line per leg: a swatch in the leg's colour (solid, or dotted for walking), the mode and minutes, then the Japanese line name. */
function legSummary(r: RouteOption) {
  return (
    <span className="block space-y-1">
      {r.legs.map((l, i) => (
        <span key={i} className="flex items-start gap-2">
          <span
            aria-hidden="true"
            className="mt-2 h-1.5 w-5 shrink-0 rounded-sm"
            style={{ background: l.mode === "walk" ? `repeating-linear-gradient(to right, ${colourFor(l.mode)} 0 3px, transparent 3px 6px)` : colourFor(l.mode) }}
          />
          <span className="min-w-0">
            {modeName(l.mode)}
            {l.minutes ? ` ${l.minutes} min` : ""}
            {l.lineName && l.mode !== "walk" && (
              <span lang="ja" className="block break-keep">
                {l.lineName}
              </span>
            )}
          </span>
        </span>
      ))}
    </span>
  );
}

function transfersText(n: number | null, legs: RouteLeg[]) {
  if (!n || legs.every((l) => l.mode === "walk")) return null;
  return `${n} ${n === 1 ? "transfer" : "transfers"}`;
}

function savedText(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + ", " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function LegRow({ trip, from, to, dayDate, state: shared, onState }: { trip: TripView; from: StopView; to: StopView; dayDate: string; state?: RouteState; onState: (s: RouteState) => void }) {
  const [busy, setBusy] = useState<{ loading: boolean; error?: string }>({ loading: false });
  const [open, setOpen] = useState(false);
  const [confirmRefresh, setConfirmRefresh] = useState(false);
  const missing = from.place.lat === null || to.place.lat === null;
  const result = shared?.result;
  const selected = result?.routes[shared?.selected ?? 0];

  useEffect(() => {
    if (!confirmRefresh) return;
    const t = setTimeout(() => setConfirmRefresh(false), 4000);
    return () => clearTimeout(t);
  }, [confirmRefresh]);

  async function lookup(refresh: boolean) {
    setBusy({ loading: true });
    const startTime = from.plannedStart ?? `${dayDate}T09:00:00+09:00`;
    const r = await call<RouteResult>("POST", `/api/trips/${trip.id}/route`, { fromPlaceId: from.place.id, toPlaceId: to.place.id, startTime, refresh });
    if (!r.ok) setBusy({ loading: false, error: r.data.error ?? `Couldn't get a route (${r.status}). Try again in a moment.` });
    else {
      setBusy({ loading: false });
      const res = r.data as unknown as RouteResult;
      onState({ result: res, selected: defaultRouteIndex(res.routes) });
    }
  }

  return (
    <div className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-3">
      <div className="flex justify-center" aria-hidden="true">
        <LegRail legs={selected?.legs ?? null} />
      </div>
      <div className="min-w-0 py-2 text-base">
        {!result && (
          <div className="flex flex-wrap items-center gap-3">
            <button className={btn} disabled={missing || busy.loading} onClick={() => lookup(false)} aria-label={busy.loading ? "Finding route" : `Show route to ${to.place.name}`}>
              {busy.loading ? "Finding route…" : "Show route"}
            </button>
            {missing && <span className="text-sm font-medium text-alert">Add a pin to both places first.</span>}
          </div>
        )}
        {busy.error && (
          <p role="alert" className="mt-1 font-medium text-alert">
            {busy.error}
          </p>
        )}
        {result && result.routes.length === 0 && <p className="text-ink-soft">No route found for this time.</p>}
        {result && selected && (
          <div>
            <button type="button" className="block min-h-11 w-full text-left" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
              <span className="block text-base font-semibold tabular-nums">
                {selected.departs?.slice(11, 16)} → {selected.arrives?.slice(11, 16)} · {selected.minutes} min
                {selected.fareYen !== null && <span className="whitespace-nowrap"> · ¥{selected.fareYen.toLocaleString()}</span>}
              </span>
              {to.plannedStart && selected.arrives && new Date(selected.arrives).getTime() > new Date(to.plannedStart).getTime() && (
                <span className="block text-sm font-semibold text-alert">
                  Arrives after the planned {new Date(to.plannedStart).toLocaleTimeString("en-GB", { timeZone: trip.timezone, hour: "2-digit", minute: "2-digit" })}
                </span>
              )}
              <span className="mt-1 block text-base text-ink-soft">{legSummary(selected)}</span>
              <span className="mt-1 block text-sm text-ink-soft">
                {result.mock ? "Sample data" : `${result.cached ? "Saved" : "Fetched"} ${savedText(result.fetchedAt)}`} · timetable
                <br />
                {[transfersText(selected.transfers, selected.legs), selected.fareYen !== null && trip.fx ? `≈ ${formatMoney(selected.fareYen * trip.fx.rate, trip.baseCurrency)}` : null].filter(Boolean).join(" · ")}
                {result.routes.length > 1 && <span className="font-semibold text-sign"> {open ? "Hide" : `${result.routes.length} options`}</span>}
                {result.routes.length === 1 && <span className="font-semibold text-sign"> {open ? "Hide details" : "Details"}</span>}
              </span>
            </button>

            {open && (
              <div className="mt-3 space-y-2 border-t border-rule pt-3">
                {result.routes.length > 1 && <p className="text-sm text-ink-soft">Choose an option to draw it on the map and timeline.</p>}
                {result.routes.map((r, i) => (
                  <button
                    type="button"
                    key={i}
                    onClick={() => shared && onState({ ...shared, selected: i })}
                    aria-pressed={shared?.selected === i}
                    className={`block min-h-11 w-full rounded-lg border-2 p-2 text-left ${shared?.selected === i ? "border-ink bg-ground" : "border-rule bg-panel hover:border-ink-soft"}`}
                  >
                    <span className="block font-semibold tabular-nums">
                      {r.departs?.slice(11, 16)} → {r.arrives?.slice(11, 16)} · {r.minutes} min
                      {r.fareYen !== null && <> · ¥{r.fareYen.toLocaleString()}</>}
                    </span>
                    {r.legs.length > 0 && (
                      <span className="my-1 flex h-2 w-full gap-px overflow-hidden rounded" aria-hidden="true">
                        {r.legs.map((l, k) => (
                          <span key={k} style={{ flexGrow: Math.max(l.minutes ?? 1, 1), background: colourFor(l.mode), opacity: l.mode === "walk" ? 0.55 : 1 }} />
                        ))}
                      </span>
                    )}
                    <span className="block text-sm text-ink-soft">{legSummary(r)}</span>
                  </button>
                ))}
                <p className="text-sm text-ink-soft">
                  {result.mock ? "Sample data. " : ""}
                  {result.cached ? "Saved" : "Fetched"} {savedText(result.fetchedAt)} · timetable, not live · {result.quota.used}/{result.quota.limit} lookups used this month
                </p>
                <div className="flex flex-wrap gap-2">
                  <button className={btn} onClick={() => lookup(false)} disabled={busy.loading}>
                    Reload saved
                  </button>
                  <button
                    className={`${btn} ${confirmRefresh ? "border-alert text-alert" : ""}`}
                    disabled={busy.loading || result.quota.blocked}
                    onClick={() => {
                      if (!confirmRefresh) return setConfirmRefresh(true);
                      setConfirmRefresh(false);
                      lookup(true);
                    }}
                  >
                    {confirmRefresh ? "Tap again: uses 1 lookup" : "Update (uses 1 lookup)"}
                  </button>
                </div>
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft" aria-label="Colour key">
                  {MODE_LEGEND.map((l) => (
                    <li key={l.label} className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-1.5 w-5 rounded" style={{ background: l.colour }} />
                      {l.label}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------- add things
function AddStop({ tripId, dayId, places, run }: { tripId: string; dayId: string; places: PlaceView[]; run: Run }) {
  const [placeId, setPlaceId] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-2 text-base">
      <select className={`${field} min-w-0 flex-1 basis-56`} value={placeId} onChange={(e) => setPlaceId(e.target.value)} aria-label="Add an existing place to this day">
        <option value="">Add an existing place to this day…</option>
        {places.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      <button
        className={btn}
        disabled={!placeId}
        onClick={async () => {
          if (await run(call("POST", `/api/trips/${tripId}/stops`, { dayId, placeId }))) setPlaceId("");
        }}
      >
        Add stop
      </button>
    </div>
  );
}

function AddPlaceForm({ tripId, days, run }: { tripId: string; days: DayView[]; run: Run }) {
  const [name, setName] = useState("");
  const [nameJa, setNameJa] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [dayId, setDayId] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const la = lat.trim() === "" ? null : Number(lat);
    const lo = lng.trim() === "" ? null : Number(lng);
    if (!name.trim()) return setMsg("Give the place a name.");
    if ((la === null) !== (lo === null) || [la, lo].some((v) => v !== null && !Number.isFinite(v))) return setMsg("Enter both latitude and longitude as numbers (e.g. 33.5902 and 130.4207), or leave both empty.");
    setMsg(null);
    if (await run(call("POST", `/api/trips/${tripId}/places`, { name: name.trim(), nameJa: nameJa.trim() || null, lat: la, lng: lo, dayId: dayId || undefined }))) {
      setName("");
      setNameJa("");
      setLat("");
      setLng("");
    }
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-dashed border-rule bg-panel p-4 text-base">
      <h2 className="mb-3 text-lg font-semibold">Add a new place</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          Name
          <input className={`${field} mt-1 w-full`} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Japanese name <span className="text-ink-soft">(optional)</span>
          <input lang="ja" className={`${field} mt-1 w-full`} value={nameJa} onChange={(e) => setNameJa(e.target.value)} />
        </label>
        <label>
          Latitude
          <input className={`${field} mt-1 w-full`} value={lat} onChange={(e) => setLat(e.target.value)} inputMode="decimal" placeholder="33.5902" />
        </label>
        <label>
          Longitude
          <input className={`${field} mt-1 w-full`} value={lng} onChange={(e) => setLng(e.target.value)} inputMode="decimal" placeholder="130.4207" />
        </label>
        <label className="sm:col-span-2">
          Add to day
          <select className={`${field} mt-1 w-full`} value={dayId} onChange={(e) => setDayId(e.target.value)}>
            <option value="">(just save the place)</option>
            {days.map((d, i) => {
              const l = dayLabel(d.date);
              return (
                <option key={d.id} value={d.id}>
                  Day {i + 1} · {l.weekday} {l.short}
                </option>
              );
            })}
          </select>
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button className={btnPrimary}>Add place</button>
        {msg && <p role="alert" className="font-medium text-alert">{msg}</p>}
      </div>
    </form>
  );
}
