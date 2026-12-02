"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { DayView, MemberView, PlaceView, RouteResult, StopView, TripView } from "./types";
import { formatMoney } from "@/lib/money";
import { toLocalHm, toLocalIso } from "@/lib/time";

type CallResult<T = Record<string, unknown>> = { ok: boolean; status: number; data: T & { error?: string } };

async function call<T = Record<string, unknown>>(method: string, url: string, body?: unknown): Promise<CallResult<T>> {
  const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

const input = "rounded border border-stone-300 px-2 py-1 text-sm";
const btn = "rounded border border-stone-300 px-2 py-1 text-xs hover:bg-stone-100 disabled:opacity-40";

export function ItineraryView({ trip, days, places, members }: { trip: TripView; days: DayView[]; places: PlaceView[]; members: MemberView[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function run(p: Promise<CallResult>) {
    const r = await p;
    if (!r.ok) setError(r.data.error ?? `Request failed (${r.status})`);
    else {
      setError(null);
      router.refresh();
    }
    return r.ok;
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-stone-600">
        Routes are timetable searches for the planned departure time (not live delays). Results are saved, and each fresh lookup uses one of the free plan&apos;s 500 monthly calls.
      </p>
      {error && <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}

      {days.map((day) => (
        <section key={day.id} className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
          <header className="mb-3">
            <h2 className="font-semibold">
              {day.date} {day.title ? `· ${day.title}` : ""}
            </h2>
            {day.notes && <p className="text-sm text-stone-600">{day.notes}</p>}
          </header>

          <ol className="space-y-3">
            {day.stops.map((stop, i) => (
              <li key={stop.id}>
                {i > 0 && <RouteBetween trip={trip} tripId={trip.id} from={day.stops[i - 1]} to={stop} dayDate={day.date} />}
                <StopCard trip={trip} stop={stop} index={i} count={day.stops.length} members={members} run={run} />
              </li>
            ))}
            {day.stops.length === 0 && <li className="text-sm text-stone-500">No stops yet.</li>}
          </ol>

          <AddStop tripId={trip.id} dayId={day.id} places={places} run={run} />
        </section>
      ))}

      <AddPlaceForm tripId={trip.id} days={days} run={run} />
    </div>
  );
}

// ----------------------------------------------------------------- stop card
function StopCard({ trip, stop, index, count, members, run }: { trip: TripView; stop: StopView; index: number; count: number; members: MemberView[]; run: (p: Promise<CallResult>) => Promise<boolean> }) {
  const [spendOpen, setSpendOpen] = useState(false);
  const [coordsOpen, setCoordsOpen] = useState(false);
  const time = toLocalHm(stop.plannedStart, trip.timezone);
  const base = `/api/trips/${trip.id}/stops/${stop.id}`;
  const canRoute = stop.place.lat !== null;

  return (
    <div className="rounded-lg border border-stone-200 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="font-medium">
            {time && <span className="mr-2 font-mono text-sm text-stone-600">{time}</span>}
            {stop.place.name}
          </div>
          <div className="mt-1 flex flex-wrap gap-1 text-xs">
            <span className="rounded bg-stone-100 px-1.5 py-0.5">{stop.place.kind}</span>
            {stop.fixed && <span className="rounded bg-amber-100 px-1.5 py-0.5">fixed</span>}
            {stop.optional && <span className="rounded bg-sky-100 px-1.5 py-0.5">optional</span>}
            {!canRoute && <span className="rounded bg-red-100 px-1.5 py-0.5">no coordinates</span>}
            {canRoute && stop.place.coordsApprox && <span className="rounded bg-yellow-100 px-1.5 py-0.5">approx. location</span>}
            {stop.spentBase > 0 && <span className="rounded bg-emerald-100 px-1.5 py-0.5">spent {formatMoney(stop.spentBase, trip.baseCurrency)}</span>}
          </div>
          {stop.note && <p className="mt-1 text-sm text-stone-600">{stop.note}</p>}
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
function RouteBetween({ trip, tripId, from, to, dayDate }: { trip: TripView; tripId: string; from: StopView; to: StopView; dayDate: string }) {
  const [state, setState] = useState<{ loading: boolean; result?: RouteResult; error?: string }>({ loading: false });
  const missing = from.place.lat === null || to.place.lat === null;

  async function lookup(refresh: boolean) {
    setState((s) => ({ ...s, loading: true, error: undefined }));
    const startTime = from.plannedStart ?? `${dayDate}T09:00:00+09:00`;
    const r = await call<RouteResult>("POST", `/api/trips/${tripId}/route`, { fromPlaceId: from.place.id, toPlaceId: to.place.id, startTime, refresh });
    if (!r.ok) setState({ loading: false, error: r.data.error ?? `Failed (${r.status})` });
    else setState({ loading: false, result: r.data as unknown as RouteResult });
  }

  return (
    <div className="my-1 ml-3 border-l-2 border-dashed border-stone-300 pl-3 text-sm">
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
            <div key={i} className="rounded bg-stone-50 p-2">
              <div className="font-medium">
                {r.departs?.slice(11, 16)} → {r.arrives?.slice(11, 16)} · {r.minutes} min · {r.transfers} transfers
                {r.fareYen !== null && <> · ¥{r.fareYen.toLocaleString()}{trip.fx ? ` (≈ ${formatMoney(r.fareYen * trip.fx.rate, trip.baseCurrency)})` : ""}</>}
              </div>
              <div className="text-xs text-stone-600">{r.legs.map((l) => `${l.mode.replace(/_/g, " ")}${l.lineName && l.mode !== "walk" ? ` (${l.lineName})` : ""}${l.minutes ? ` ${l.minutes}m` : ""}`).join(" → ")}</div>
            </div>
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
