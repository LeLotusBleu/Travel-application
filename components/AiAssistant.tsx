"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { bookingNote, dayForItem, PLACE_KIND, zonedToIso } from "@/lib/ai/booking";
import type { BookingItem, Spot } from "@/lib/ai/schemas";
import { loadGoogleMaps } from "./MapView";

export type AiDay = { id: string; date: string; title: string | null; city: string | null; places: { id: string; name: string; kind: string; lat: number | null; lng: number | null }[] };

type Origin = { placeId: string | null; name: string; nameLocal: string | null; address: string | null; city: string | null; lat: number | null; lng: number | null };
type Found = { lat: number; lng: number; address: string | null; rating: number | null; ratings: number | null; price: number | null; url: string | null };
type VideoResult = { origin: Origin | null; video: { source: string; url: string; title: string | null; author: string | null } | null; summary: string; spots: Spot[]; caveats: string | null; mock?: boolean };

const btn = "inline-flex min-h-11 items-center justify-center rounded-lg border border-rule bg-panel px-3 py-2 text-sm font-semibold text-ink hover:border-ink-soft disabled:opacity-40";
const primary = "inline-flex min-h-11 items-center justify-center rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-sign-deep disabled:opacity-40";
const field = "min-h-11 w-full rounded-lg border border-rule bg-panel px-3 text-base";
const card = "rounded-xl border border-rule bg-panel p-4";

/** Shrink a photo to about 1600px JPEG so it fits in a request body. */
async function shrink(file: File): Promise<File> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error("This browser can't read that image. Try a JPEG or PNG screenshot.");
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
  if (!blob) throw new Error("Could not process that image.");
  return new File([blob], "upload.jpg", { type: "image/jpeg" });
}

async function post(url: string, body: BodyInit, json = false) {
  const res = await fetch(url, { method: "POST", body, headers: json ? { "content-type": "application/json" } : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
}

function metres(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

const PRICE: Record<string, number> = { INEXPENSIVE: 1, MODERATE: 2, EXPENSIVE: 3, VERY_EXPENSIVE: 4 };

/** Look the spot up on Google Places so coordinates, rating and price come from real data, not the model. */
async function findOnGoogle(spot: Spot, origin: Origin | null): Promise<Found | null> {
  try {
    await loadGoogleMaps();
    const { Place } = (await google.maps.importLibrary("places")) as google.maps.PlacesLibrary;
    const query = [spot.nameLocal ?? spot.name, spot.city ?? origin?.city].filter(Boolean).join(" ");
    const { places } = await Place.searchByText({
      textQuery: query,
      fields: ["displayName", "location", "formattedAddress", "rating", "userRatingCount", "priceLevel", "googleMapsURI"],
      maxResultCount: 1,
      ...(origin?.lat != null && origin.lng != null ? { locationBias: { center: { lat: origin.lat, lng: origin.lng }, radius: 20000 } } : {}),
    });
    const p = places[0];
    if (!p?.location) return null;
    return { lat: p.location.lat(), lng: p.location.lng(), address: p.formattedAddress ?? null, rating: p.rating ?? null, ratings: p.userRatingCount ?? null, price: p.priceLevel ? (PRICE[p.priceLevel] ?? null) : null, url: p.googleMapsURI ?? null };
  } catch {
    return null; // no key, API off, or no match: the AI text and maps link still work
  }
}

function directionsUrl(spot: Spot, found: Found | null, origin: Origin | null) {
  const dest = found ? `${found.lat},${found.lng}` : [spot.nameLocal ?? spot.name, spot.city].filter(Boolean).join(" ");
  const from = origin ? [origin.nameLocal ?? origin.name, origin.address, origin.city].filter(Boolean).join(" ") : "";
  return `https://www.google.com/maps/dir/?api=1${from ? `&origin=${encodeURIComponent(from)}` : ""}&destination=${encodeURIComponent(dest)}&travelmode=transit`;
}

const dayLabel = (d: AiDay) => `${d.date}${d.city ? ` · ${d.city}` : ""}${d.title ? ` · ${d.title}` : ""}`;

export function AiAssistant({ tripId, timezone, days }: { tripId: string; timezone: string; days: AiDay[] }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
      <BookingPanel tripId={tripId} timezone={timezone} days={days} />
      <VideoPanel tripId={tripId} days={days} />
    </div>
  );
}

// ------------------------------------------------------------------ bookings
function BookingPanel({ tripId, timezone, days }: { tripId: string; timezone: string; days: AiDay[] }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [items, setItems] = useState<BookingItem[] | null>(null);
  const [picked, setPicked] = useState<boolean[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function scan() {
    setBusy(true);
    setMsg(null);
    setItems(null);
    try {
      const form = new FormData();
      if (file) form.set("image", await shrink(file));
      if (text.trim()) form.set("text", text);
      const data = (await post(`/api/trips/${tripId}/ai/booking`, form)) as { items: BookingItem[]; mock?: boolean };
      setItems(data.items);
      setPicked(data.items.map((it) => dayForItem(it, days) !== null));
      if (data.items.length === 0) setMsg({ ok: false, text: "No bookings found in that. Try a clearer screenshot or paste the confirmation text." });
      else if (data.mock) setMsg({ ok: true, text: "Sample data (AI_MOCK is on)." });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Something went wrong." });
    }
    setBusy(false);
  }

  async function apply() {
    if (!items) return;
    setBusy(true);
    setMsg(null);
    let added = 0;
    try {
      for (const [i, it] of items.entries()) {
        if (!picked[i]) continue;
        const dayId = dayForItem(it, days);
        const place = await post(`/api/trips/${tripId}/places`, JSON.stringify({ name: it.placeName, kind: PLACE_KIND[it.type], address: it.address ?? undefined, category: it.type, notes: bookingNote(it) || undefined, lat: null, lng: null }), true);
        if (dayId) {
          const time = it.startLocal?.length === 16 ? zonedToIso(it.startLocal, timezone) : null;
          await post(`/api/trips/${tripId}/stops`, JSON.stringify({ dayId, placeId: place.id, plannedStart: time ?? undefined, note: [it.title, it.confirmationCode ? `Ref ${it.confirmationCode}` : null].filter(Boolean).join(" · ").slice(0, 480) }), true);
        }
        added++;
      }
      setMsg({ ok: true, text: `Added ${added} item${added === 1 ? "" : "s"} to the itinerary.` });
      setItems(null);
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: `${e instanceof Error ? e.message : "Something went wrong."} (${added} added before it stopped.)` });
    }
    setBusy(false);
  }

  return (
    <section className={card} aria-labelledby="booking-h">
      <h2 id="booking-h" className="text-lg font-semibold">Scan a booking</h2>
      <p className="mt-1 text-sm text-ink-soft">Upload a screenshot or photo of a flight, hotel or train confirmation. It is read by AI, then added to the matching day with the time and confirmation number.</p>
      <div className="mt-3 grid gap-3">
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => setFile(e.target.files?.[0] ?? null)} disabled={busy} className="text-sm" aria-label="Booking image" />
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="Or paste the confirmation email text" className="rounded-lg border border-rule bg-panel p-3 text-base" aria-label="Booking text" />
        <div><button className={primary} onClick={scan} disabled={busy || (!file && !text.trim())}>{busy && !items ? "Reading…" : "Read booking"}</button></div>
        <p className="text-xs text-ink-soft">Images only. For a PDF, screenshot it. Check the details below before adding: AI can misread.</p>
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-3 text-sm ${msg.ok ? "text-ink-soft" : "text-alert"}`}>{msg.text}</p>}
      {items && items.length > 0 && (
        <div className="mt-4 grid gap-3">
          {items.map((it, i) => {
            const dayId = dayForItem(it, days);
            const day = days.find((d) => d.id === dayId);
            return (
              <label key={i} className="flex cursor-pointer items-start gap-3 rounded-lg border border-rule p-3">
                <input type="checkbox" className="mt-1 size-5" checked={picked[i] ?? false} onChange={(e) => setPicked((p) => p.map((v, j) => (j === i ? e.target.checked : v)))} />
                <span className="min-w-0 text-sm">
                  <span className="block text-base font-semibold">{it.title}</span>
                  <span className="block text-ink-soft">{it.type} · {it.placeName}{it.address ? ` · ${it.address}` : ""}</span>
                  <span className="block">{it.startLocal?.replace("T", " ") ?? "No date"}{it.endLocal ? ` → ${it.endLocal.replace("T", " ")}` : ""}</span>
                  {it.confirmationCode && <span className="block font-mono">Ref {it.confirmationCode}</span>}
                  {it.details && <span className="block text-ink-soft">{it.details}</span>}
                  {it.priceAmount != null && <span className="block text-ink-soft">{it.priceAmount} {it.priceCurrency}</span>}
                  <span className={`mt-1 block ${day ? "text-ink-soft" : "text-alert"}`}>{day ? `Goes on ${dayLabel(day)}` : "Date is outside this trip: it will be saved as a place only."}</span>
                </span>
              </label>
            );
          })}
          <div><button className={primary} onClick={apply} disabled={busy || !picked.some(Boolean)}>{busy ? "Adding…" : "Add selected to itinerary"}</button></div>
        </div>
      )}
    </section>
  );
}

// -------------------------------------------------------------------- videos
function VideoPanel({ tripId, days }: { tripId: string; days: AiDay[] }) {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [shots, setShots] = useState<File[]>([]);
  const [dayId, setDayId] = useState(days[1]?.id ?? days[0]?.id ?? "");
  const day = days.find((d) => d.id === dayId);
  const [originId, setOriginId] = useState("");
  const [result, setResult] = useState<VideoResult | null>(null);
  const [found, setFound] = useState<(Found | null)[]>([]);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState<Set<number>>(new Set());
  const [msg, setMsg] = useState<string | null>(null);

  const originChoices = useMemo(() => day?.places ?? [], [day]);

  async function analyze() {
    setBusy(true);
    setMsg(null);
    setResult(null);
    setAdded(new Set());
    try {
      const form = new FormData();
      form.set("url", url);
      form.set("caption", caption);
      form.set("dayId", dayId);
      if (originId) form.set("originPlaceId", originId);
      for (const f of shots.slice(0, 3)) form.append("images", await shrink(f));
      const data = (await post(`/api/trips/${tripId}/ai/video`, form)) as VideoResult;
      setResult(data);
      setFound(data.spots.map(() => null));
      const hits = await Promise.all(data.spots.map((s) => findOnGoogle(s, data.origin)));
      setFound(hits);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Something went wrong.");
    }
    setBusy(false);
  }

  async function add(i: number) {
    if (!result) return;
    const s = result.spots[i];
    const f = found[i];
    const notes = [s.recommendation, s.priceEstimate && `Price: ${s.priceEstimate}`, s.howToGetThere && `Getting there: ${s.howToGetThere}`, result.video?.url].filter(Boolean).join("\n").slice(0, 990);
    try {
      await post(`/api/trips/${tripId}/places`, JSON.stringify({ name: s.name, nameJa: s.nameLocal ?? undefined, kind: s.kind, category: s.category ?? undefined, address: f?.address ?? undefined, notes, lat: f?.lat ?? null, lng: f?.lng ?? null, dayId: dayId || undefined }), true);
      setAdded((a) => new Set(a).add(i));
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not add it.");
    }
  }

  return (
    <section className={card} aria-labelledby="video-h">
      <h2 id="video-h" className="text-lg font-semibold">Find places from a short video</h2>
      <p className="mt-1 text-sm text-ink-soft">Paste a TikTok or YouTube Shorts link. The caption and thumbnail are analysed for food and sights, then planned from where you stay that day.</p>
      <div className="mt-3 grid gap-3">
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.tiktok.com/@…/video/… or youtube.com/shorts/…" className={field} aria-label="Video link" inputMode="url" />
        <textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={2} placeholder="Optional: paste the caption or what the video says" className="rounded-lg border border-rule bg-panel p-3 text-base" aria-label="Caption" />
        <label className="grid gap-1 text-sm font-semibold">Screenshots from the video (optional, up to 3)
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={(e) => setShots(Array.from(e.target.files ?? []).slice(0, 3))} className="text-sm font-normal" />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-semibold">Which day?
            <select className={field} value={dayId} onChange={(e) => { setDayId(e.target.value); setOriginId(""); }}>
              {days.map((d) => <option key={d.id} value={d.id}>{dayLabel(d)}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">Starting from
            <select className={field} value={originId} onChange={(e) => setOriginId(e.target.value)}>
              <option value="">Day&apos;s hotel (or first stop)</option>
              {originChoices.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        </div>
        <div><button className={primary} onClick={analyze} disabled={busy || (!url.trim() && !caption.trim() && shots.length === 0)}>{busy ? "Analysing…" : "Find places"}</button></div>
      </div>
      {msg && <p role="alert" className="mt-3 text-sm text-alert">{msg}</p>}
      {result && (
        <div className="mt-4 grid gap-3">
          <p className="text-sm text-ink-soft">
            {result.origin ? <>From <b>{result.origin.name}</b>. </> : "No hotel or stop set for that day, so directions start from the city centre. "}
            {result.mock && "Sample data (AI_MOCK is on). "}
            {result.summary}
          </p>
          {result.spots.length === 0 && <p className="text-sm">No identifiable places. {result.caveats}</p>}
          {result.spots.map((s, i) => {
            const f = found[i];
            const km = f && result.origin?.lat != null && result.origin.lng != null ? metres({ lat: result.origin.lat, lng: result.origin.lng }, f) / 1000 : null;
            return (
              <article key={i} className="rounded-lg border border-rule p-3 text-sm">
                <h3 className="text-base font-semibold">{s.name}{s.nameLocal ? <span className="ml-2 font-normal text-ink-soft">{s.nameLocal}</span> : null}</h3>
                <p className="text-ink-soft">{s.kind === "restaurant" ? "Food" : "Sight"}{s.category ? ` · ${s.category}` : ""}{s.city ? ` · ${s.city}` : ""} · {s.confidence} confidence</p>
                <p className="mt-2">{s.recommendation}</p>
                {s.priceEstimate && <p className="mt-1"><b>Price:</b> {s.priceEstimate}</p>}
                {s.bestTime && <p><b>Best time:</b> {s.bestTime}</p>}
                {s.howToGetThere && <p className="mt-1"><b>Getting there:</b> {s.howToGetThere}</p>}
                {f && <p className="mt-1 text-ink-soft">Google: {f.rating ? `★${f.rating} (${f.ratings ?? 0})` : "no rating"}{f.price ? ` · ${"$".repeat(f.price)}` : ""}{km != null ? ` · ${km.toFixed(1)} km straight line` : ""}</p>}
                <p className="mt-1 text-xs text-ink-soft">Why: {s.evidence}. Times and prices are AI estimates.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <a className={btn} href={directionsUrl(s, f, result.origin)} target="_blank" rel="noopener noreferrer">Directions in Google Maps</a>
                  <button className={btn} onClick={() => add(i)} disabled={added.has(i)}>{added.has(i) ? "Added" : day ? `Add to ${day.date}` : "Add to trip"}</button>
                </div>
              </article>
            );
          })}
          {result.caveats && result.spots.length > 0 && <p className="text-xs text-ink-soft">{result.caveats}</p>}
        </div>
      )}
    </section>
  );
}
