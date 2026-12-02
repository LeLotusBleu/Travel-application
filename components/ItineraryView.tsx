"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import type { DayView, MemberView, PlaceView, RouteResult, StopView, TripView } from "./types";
import type { MapRoute, MapStop } from "./MapView";
import { formatMoney } from "@/lib/money";
import { toLocalHm, toLocalIso } from "@/lib/time";

// Leaflet touches `window`, so it is loaded in the browser only.
const MapView = dynamic(() => import("./MapView").then((m) => m.MapView), {
  ssr: false,
  loading: () => <div className="h-[22rem] animate-pulse rounded-xl border border-stone-200 bg-stone-100 lg:h-[32rem]" />,
});

type CallResult<T = Record<string, unknown>> = { ok: boolean; status: number; data: T & { error?: string } };

async function call<T = Record<string, unknown>>(method: string, url: string, body?: unknown): Promise<CallResult<T>> {
  const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

const input = "rounded-md border border-stone-300 bg-white px-2 py-1 text-sm focus:border-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-200";
const btn = "rounded-md border border-stone-300 bg-white px-2 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-40";

type RouteState = { result: RouteResult; selected: number };
type RouteStore = Record<string, RouteState>;
const pairKey = (fromId: string, toId: string) => `${fromId}>${toId}`;

const KIND_STYLE: Record<string, string> = {
  hotel: "bg-indigo-100 text-indigo-800",
  restaurant: "bg-orange-100 text-orange-800",
  site: "bg-emerald-100 text-emerald-800",
  hub: "bg-sky-100 text-sky-800",
};

function dayLabel(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  return {
    weekday: d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }),
    short: d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
    long: d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
  };
}

export function ItineraryView({ trip, days, places, members }: { trip: TripView; days: DayView[]; places: PlaceView[]; members: MemberView[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [activeDayId, setActiveDayId] = useState(days[0]?.id ?? "");
  const [activeStopId, setActiveStopId] = useState<string | null>(null);
  const [routes, setRoutes] = useState<RouteStore>({});

  async function run(p: Promise<CallResult>) {
    const r = await p;
    if (!r.ok) setError(r.data.error ?? `Request failed (${r.status})`);
    else {
      setError(null);
      router.refresh();
    }
    return r.ok;
  }

  const dayIndex = Math.max(0, days.findIndex((d) => d.id === activeDayId));
  const day = days[dayIndex];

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

  if (days.length === 0) return <p className="text-sm text-stone-600">This trip has no days yet.</p>;

  return (
    <div className="space-y-5">
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div role="tablist" aria-label="Days" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {days.map((d, i) => {
          const l = dayLabel(d.date);
          const active = d.id === day.id;
          return (
            <button
              key={d.id}
              role="tab"
              aria-selected={active}
              onClick={() => { setActiveDayId(d.id); setActiveStopId(null); }}
              className={`shrink-0 rounded-xl border px-3 py-2 text-left transition ${active ? "border-stone-900 bg-stone-900 text-white shadow" : "border-stone-200 bg-white text-stone-700 hover:border-stone-400"}`}
            >
              <div className={`text-[11px] font-medium uppercase tracking-wide ${active ? "text-stone-300" : "text-stone-500"}`}>Day {i + 1} · {l.weekday}</div>
              <div className="text-sm font-semibold">{l.short}</div>
              {d.city && <div className={`text-xs ${active ? "text-stone-300" : "text-stone-500"}`}>{d.city}</div>}
            </button>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section role="tabpanel" className="order-2 space-y-4 lg:order-1">
          <header>
            <h2 className="text-lg font-semibold">
              Day {dayIndex + 1}{day.title ? ` · ${day.title}` : ""}
            </h2>
            <p className="text-sm text-stone-500">{dayLabel(day.date).long}</p>
            {day.notes && <p className="mt-1 text-sm text-stone-600">{day.notes}</p>}
          </header>

          <ol className="space-y-1">
            {day.stops.map((stop, i) => (
              <li key={stop.id}>
                {i > 0 && (
                  <RouteBetween
                    trip={trip}
                    tripId={trip.id}
                    from={day.stops[i - 1]}
                    to={stop}
                    dayDate={day.date}
                    state={routes[pairKey(day.stops[i - 1].id, stop.id)]}
                    onState={(s) => setRoutes((r) => ({ ...r, [pairKey(day.stops[i - 1].id, stop.id)]: s }))}
                  />
                )}
                <StopCard trip={trip} stop={stop} index={i} count={day.stops.length} members={members} run={run} active={activeStopId === stop.id} onSelect={() => setActiveStopId(stop.id)} />
              </li>
            ))}
            {day.stops.length === 0 && <li className="rounded-lg border border-dashed border-stone-300 p-4 text-sm text-stone-500">No stops yet for this day.</li>}
          </ol>

          <AddStop tripId={trip.id} dayId={day.id} places={places} run={run} />
        </section>

        <div className="order-1 lg:order-2">
          <div className="lg:sticky lg:top-4">
            {mapStops.length > 0 ? (
              <MapView stops={mapStops} routes={mapRoutes} activeStopId={activeStopId} />
            ) : (
              <div className="rounded-xl border border-dashed border-stone-300 p-6 text-sm text-stone-500">Add coordinates to this day&apos;s places to see them on the map.</div>
            )}
          </div>
        </div>
      </div>

      <p className="text-xs text-stone-500">
        Routes are timetable searches for the planned departure time (not live delays). Results are saved, and each fresh lookup uses one of the free plan&apos;s 500 monthly calls.
      </p>
      <AddPlaceForm tripId={trip.id} days={days} run={run} />
    </div>
  );
}

// ----------------------------------------------------------------- stop card
function StopCard({ trip, stop, index, count, members, run, active, onSelect }: { trip: TripView; stop: StopView; index: number; count: number; members: MemberView[]; run: (p: Promise<CallResult>) => Promise<boolean>; active: boolean; onSelect: () => void }) {
  const [spendOpen, setSpendOpen] = useState(false);
  const [coordsOpen, setCoordsOpen] = useState(false);
  const time = toLocalHm(stop.plannedStart, trip.timezone);
  const base = `/api/trips/${trip.id}/stops/${stop.id}`;
  const canRoute = stop.place.lat !== null;

  return (
    <div onClick={onSelect} className={`rounded-xl border bg-white p-3 shadow-sm transition ${active ? "border-rose-400 ring-2 ring-rose-100" : "border-stone-200 hover:border-stone-300"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 gap-3">
          <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white ${active ? "bg-rose-700" : "bg-stone-900"}`}>{index + 1}</span>
          <div className="min-w-0">
          <div className="font-medium">
            {time && <span className="mr-2 font-mono text-sm text-stone-500">{time}</span>}
            {stop.place.name}
          </div>
          <div className="mt-1 flex flex-wrap gap-1 text-xs">
            <span className={`rounded-full px-2 py-0.5 ${KIND_STYLE[stop.place.kind] ?? "bg-stone-100 text-stone-700"}`}>{stop.place.kind}</span>
            {stop.fixed && <span className="rounded bg-amber-100 px-1.5 py-0.5">fixed</span>}
            {stop.optional && <span className="rounded bg-sky-100 px-1.5 py-0.5">optional</span>}
            {!canRoute && <span className="rounded bg-red-100 px-1.5 py-0.5">no coordinates</span>}
            {canRoute && stop.place.coordsApprox && <span className="rounded bg-yellow-100 px-1.5 py-0.5">approx. location</span>}
            {stop.spentBase > 0 && <span className="rounded bg-emerald-100 px-1.5 py-0.5">spent {formatMoney(stop.spentBase, trip.baseCurrency)}</span>}
          </div>
          {stop.note && <p className="mt-1 text-sm text-stone-600">{stop.note}</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-1">
          <button className={btn} disabled={index === 0} onClick={() => run(call("PATCH", base, { move: "up" }))} aria-label="Move up">↑</button>
          <button className={btn} disabled={index === count - 1} onClick={() => run(call("PATCH", base, { move: "down" }))} aria-label="Move down">↓</button>
          <button className={btn} onClick={() => setSpendOpen((v) => !v)}>Add spend</button>
          <button className={btn} onClick={() => setCoordsOpen((v) => !v)}>Edit location/time</button>
          <button className={btn} onClick={() => confirm(`Remove "${stop.place.name}" from this day?`) && run(call("DELETE", base))}>Remove</button>
        </div>
      </div>
      {spendOpen && <SpendForm trip={trip} stop={stop} members={members} run={run} onDone={() => setSpendOpen(false)} />}
      {coordsOpen && <EditStop trip={trip} stop={stop} run={run} onDone={() => setCoordsOpen(false)} />}
    </div>
  );
}

function EditStop({ trip, stop, run, onDone }: { trip: TripView; stop: StopView; run: (p: Promise<CallResult>) => Promise<boolean>; onDone: () => void }) {
  const [lat, setLat] = useState(stop.place.lat?.toString() ?? "");
  const [lng, setLng] = useState(stop.place.lng?.toString() ?? "");
  const [time, setTime] = useState((stop.plannedStart && toLocalIso(stop.plannedStart, trip.timezone)?.slice(0, 16)) || "");
  const [msg, setMsg] = useState<string | null>(null);

  async function save() {
    const coordsChanged = lat !== (stop.place.lat?.toString() ?? "") || lng !== (stop.place.lng?.toString() ?? "");
    if (coordsChanged) {
      const la = Number(lat), lo = Number(lng);
      if (!Number.isFinite(la) || !Number.isFinite(lo) || lat.trim() === "" || lng.trim() === "") return setMsg("Enter both latitude and longitude as numbers.");
      if (!(await run(call("PATCH", `/api/trips/${trip.id}/places/${stop.place.id}`, { lat: la, lng: lo })))) return;
    }
    if (!(await run(call("PATCH", `/api/trips/${trip.id}/stops/${stop.id}`, { plannedStart: time || null })))) return;
    onDone();
  }

  return (
    <div className="mt-3 flex flex-wrap items-end gap-2 border-t pt-3 text-sm">
      <label>Latitude<br /><input className={input} value={lat} onChange={(e) => setLat(e.target.value)} inputMode="decimal" /></label>
      <label>Longitude<br /><input className={input} value={lng} onChange={(e) => setLng(e.target.value)} inputMode="decimal" /></label>
      <label>Planned time (local)<br /><input type="datetime-local" className={input} value={time} onChange={(e) => setTime(e.target.value)} /></label>
      <button className={btn} onClick={save}>Save</button>
      {msg && <span role="alert" className="text-red-600">{msg}</span>}
    </div>
  );
}

// ----------------------------------------------------------------- spending
const CATS = ["food", "shopping", "activity", "transport", "other"] as const;

function SpendForm({ trip, stop, members, run, onDone }: { trip: TripView; stop: StopView; members: MemberView[]; run: (p: Promise<CallResult>) => Promise<boolean>; onDone: () => void }) {
  const [category, setCategory] = useState<(typeof CATS)[number]>("food");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState(trip.fx?.from ?? trip.baseCurrency);
  const [fxRate, setFxRate] = useState("");
  const [paidBy, setPaidBy] = useState(members.find((m) => m.isMe)?.id ?? members[0]?.id ?? "");
  const [among, setAmong] = useState<string[]>(members.map((m) => m.id));
  const [msg, setMsg] = useState<string | null>(null);
  const needsRate = currency.toUpperCase() !== trip.baseCurrency && currency.toUpperCase() !== trip.fx?.from;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(amount);
    if (!(n > 0)) return setMsg("Enter an amount greater than zero.");
    if (among.length === 0) return setMsg("Pick at least one person to split between.");
    const body = {
      description: description.trim() || `${category} at ${stop.place.name}`,
      category,
      amount: n,
      currency: currency.toUpperCase(),
      fxRate: needsRate ? Number(fxRate) : undefined,
      placeId: stop.place.id,
      paidBy,
      split: { mode: "equal", members: among.map((memberId) => ({ memberId })) },
    };
    if (needsRate && !(body.fxRate! > 0)) return setMsg(`Enter the exchange rate: 1 ${body.currency} = ? ${trip.baseCurrency}`);
    if (await run(call("POST", `/api/trips/${trip.id}/transactions`, body))) onDone();
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-2 border-t pt-3 text-sm">
      <div className="flex flex-wrap gap-2">
        <select className={input} value={category} onChange={(e) => setCategory(e.target.value as (typeof CATS)[number])} aria-label="Category">
          {CATS.map((c) => <option key={c}>{c}</option>)}
        </select>
        <input className={input} placeholder="What was it? (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
        <input className={`${input} w-28`} placeholder="Amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount" />
        <input className={`${input} w-20 uppercase`} maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value)} aria-label="Currency" />
        {needsRate && <input className={`${input} w-32`} placeholder={`1 ${currency.toUpperCase()} = ? ${trip.baseCurrency}`} inputMode="decimal" value={fxRate} onChange={(e) => setFxRate(e.target.value)} />}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label>Paid by <select className={input} value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>{members.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
        <span>Split equally between:</span>
        {members.map((m) => (
          <label key={m.id} className="flex items-center gap-1">
            <input type="checkbox" checked={among.includes(m.id)} onChange={(e) => setAmong(e.target.checked ? [...among, m.id] : among.filter((x) => x !== m.id))} />
            {m.label}
          </label>
        ))}
        <button className="rounded bg-stone-900 px-3 py-1 text-white">Save</button>
      </div>
      {msg && <p role="alert" className="text-red-600">{msg}</p>}
    </form>
  );
}

// -------------------------------------------------------------------- routes
function RouteBetween({ trip, tripId, from, to, dayDate, state: shared, onState }: { trip: TripView; tripId: string; from: StopView; to: StopView; dayDate: string; state?: RouteState; onState: (s: RouteState) => void }) {
  const [busy, setBusy] = useState<{ loading: boolean; error?: string }>({ loading: false });
  const state = { loading: busy.loading, error: busy.error, result: shared?.result };
  const missing = from.place.lat === null || to.place.lat === null;

  async function lookup(refresh: boolean) {
    setBusy({ loading: true });
    const startTime = from.plannedStart ?? `${dayDate}T09:00:00+09:00`;
    const r = await call<RouteResult>("POST", `/api/trips/${tripId}/route`, { fromPlaceId: from.place.id, toPlaceId: to.place.id, startTime, refresh });
    if (!r.ok) setBusy({ loading: false, error: r.data.error ?? `Failed (${r.status})` });
    else {
      setBusy({ loading: false });
      onState({ result: r.data as unknown as RouteResult, selected: 0 });
    }
  }

  return (
    <div className="my-1 ml-3 border-l-2 border-dashed border-stone-300 py-1 pl-4 text-sm">
      <div className="flex flex-wrap items-center gap-2 text-stone-600">
        <span>↓ travel to {to.place.name}</span>
        <button className={btn} disabled={missing || state.loading} onClick={() => lookup(false)} title={missing ? "Add coordinates to both places first" : undefined}>
          {state.loading ? "Checking…" : state.result ? "Reload saved" : "Check route"}
        </button>
        {state.result && (
          <button
            className={btn}
            disabled={state.loading || state.result.quota.blocked}
            onClick={() => confirm(`Fetch fresh results? This uses 1 of the ${state.result!.quota.limit} monthly calls (${state.result!.quota.used} used).`) && lookup(true)}
          >
            Refresh (uses 1 call)
          </button>
        )}
        {missing && <span className="text-xs text-red-600">needs coordinates</span>}
      </div>
      {state.error && <p role="alert" className="mt-1 text-red-600">{state.error}</p>}
      {state.result && (
        <div className="mt-2 space-y-2">
          <p className="text-xs text-stone-500">
            {state.result.mock ? "Sample data (mock mode). " : ""}
            {state.result.cached ? "Saved result" : "Fresh result"} · fetched {new Date(state.result.fetchedAt).toLocaleString()} · {state.result.quota.used}/{state.result.quota.limit} calls used this month
          </p>
          {state.result.routes.length === 0 && <p>No route found.</p>}
          {state.result.routes.map((r, i) => (
            <button
              type="button"
              key={i}
              onClick={() => shared && onState({ ...shared, selected: i })}
              aria-pressed={shared?.selected === i}
              className={`block w-full rounded-lg border p-2 text-left ${shared?.selected === i ? "border-stone-900 bg-white shadow-sm" : "border-stone-200 bg-stone-50 hover:border-stone-400"}`}
            >
              <div className="font-medium">
                {r.departs?.slice(11, 16)} → {r.arrives?.slice(11, 16)} · {r.minutes} min · {r.transfers} transfers
                {r.fareYen !== null && <> · ¥{r.fareYen.toLocaleString()}{trip.fx ? ` (≈ ${formatMoney(r.fareYen * trip.fx.rate, trip.baseCurrency)})` : ""}</>}
              </div>
              <div className="text-xs text-stone-600">{r.legs.map((l) => `${l.mode.replace(/_/g, " ")}${l.lineName && l.mode !== "walk" ? ` (${l.lineName})` : ""}${l.minutes ? ` ${l.minutes}m` : ""}`).join(" → ")}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------------------- add things
function AddStop({ tripId, dayId, places, run }: { tripId: string; dayId: string; places: PlaceView[]; run: (p: Promise<CallResult>) => Promise<boolean> }) {
  const [placeId, setPlaceId] = useState("");
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
      <select className={input} value={placeId} onChange={(e) => setPlaceId(e.target.value)} aria-label="Add an existing place to this day">
        <option value="">Add an existing place to this day…</option>
        {places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <button className={btn} disabled={!placeId} onClick={async () => { if (await run(call("POST", `/api/trips/${tripId}/stops`, { dayId, placeId }))) setPlaceId(""); }}>Add</button>
    </div>
  );
}

function AddPlaceForm({ tripId, days, run }: { tripId: string; days: DayView[]; run: (p: Promise<CallResult>) => Promise<boolean> }) {
  const [name, setName] = useState("");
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
    if (await run(call("POST", `/api/trips/${tripId}/places`, { name: name.trim(), lat: la, lng: lo, dayId: dayId || undefined }))) {
      setName(""); setLat(""); setLng("");
    }
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-dashed border-stone-300 bg-white p-4 text-sm">
      <h2 className="mb-2 font-medium">Add a new place of interest</h2>
      <div className="flex flex-wrap items-end gap-2">
        <label>Name<br /><input className={input} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>Latitude<br /><input className={`${input} w-32`} value={lat} onChange={(e) => setLat(e.target.value)} inputMode="decimal" placeholder="33.5902" /></label>
        <label>Longitude<br /><input className={`${input} w-32`} value={lng} onChange={(e) => setLng(e.target.value)} inputMode="decimal" placeholder="130.4207" /></label>
        <label>Add to day<br />
          <select className={input} value={dayId} onChange={(e) => setDayId(e.target.value)}>
            <option value="">(just save the place)</option>
            {days.map((d) => <option key={d.id} value={d.id}>{d.date}</option>)}
          </select>
        </label>
        <button className="rounded bg-stone-900 px-3 py-1.5 text-white">Add place</button>
      </div>
      {msg && <p role="alert" className="mt-2 text-red-600">{msg}</p>}
    </form>
  );
}
