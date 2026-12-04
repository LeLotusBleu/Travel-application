"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { bookingNote, dayForItem, PLACE_KIND, zonedToIso } from "@/lib/ai/booking";
import type { BookingItem, Spot } from "@/lib/ai/schemas";
import { dayLabel, metres, type AiDay } from "./ai/format";
import { directionsUrl, findOnGoogle, type Origin } from "./ai/google";
import { Evidence, type EvidenceItem } from "./ai/Evidence";
import { extractFrames, frameObjectUrls, isVideoFile } from "./ai/frames";
import { Icon } from "./ai/icons";
import { formatPrice, type Fx } from "./ai/price";
import { RunProgress, SkeletonCard, type StageDef } from "./ai/Progress";
import { SpotCard, type Found } from "./ai/SpotCard";
import { TicketCard } from "./ai/TicketCard";
import { useAiRun } from "./ai/useAiRun";

export type { AiDay } from "./ai/format";

type VideoMeta = { origin: Origin | null; video: { source: string; url: string; title: string | null; author: string | null; thumbnail: string | null } | null; evidence?: EvidenceItem[] };

const field = "min-h-11 w-full rounded-lg border border-rule bg-panel px-3 text-base";
const area = "w-full rounded-lg border border-rule bg-panel p-3 text-base";
const primary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-ink px-5 text-base font-semibold text-white hover:bg-sign-deep disabled:opacity-40";
const panel = "rounded-xl border border-rule bg-panel p-4 sm:p-5";
const label = "grid gap-1.5 text-sm font-semibold";

const BOOKING_STAGES: StageDef[] = [
  { id: "read", label: "Reading", doing: "Reading your booking" },
  { id: "ai", label: "Extracting details", doing: "Extracting details" },
];
const VIDEO_STAGES: StageDef[] = [
  { id: "link", label: "Reading the link", doing: "Reading the link and its caption" },
  { id: "transcript", label: "Listening", doing: "Getting what is said in the video" },
  { id: "frames", label: "Looking", doing: "Getting frames from the video" },
  { id: "ai", label: "Finding places", doing: "Finding places" },
];

/** Shrink a photo to about 1600px JPEG so it fits in a request body. */
export async function shrink(file: File): Promise<File> {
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

async function postJson(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as { id: string };
}

export function AiAssistant({ tripId, timezone, baseCurrency, fx, days }: { tripId: string; timezone: string; baseCurrency: string; fx: Fx; days: AiDay[] }) {
  const [tab, setTab] = useState<"booking" | "video">("booking");
  const tabs = [
    { id: "booking" as const, label: "Scan a booking", icon: "ticket" as const },
    { id: "video" as const, label: "From a short video", icon: "play" as const },
  ];
  return (
    <div className="grid gap-5">
      <div role="tablist" aria-label="Smart add" className="flex gap-1 rounded-xl bg-white p-1 ring-1 ring-rule sm:inline-flex">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-base font-semibold sm:flex-none ${tab === t.id ? "bg-ink text-white" : "text-ink hover:bg-ground"}`}
          >
            <Icon name={t.icon} className="size-5" />
            {t.label}
          </button>
        ))}
      </div>
      {/* Both panels stay mounted so results and an in-flight request survive switching tabs. */}
      <div role="tabpanel" id="panel-booking" aria-labelledby="tab-booking" hidden={tab !== "booking"}>
        <BookingPanel tripId={tripId} timezone={timezone} days={days} />
      </div>
      <div role="tabpanel" id="panel-video" aria-labelledby="tab-video" hidden={tab !== "video"}>
        <VideoPanel tripId={tripId} timezone={timezone} baseCurrency={baseCurrency} fx={fx} days={days} />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ bookings
function BookingPanel({ tripId, timezone, days }: { tripId: string; timezone: string; days: AiDay[] }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Record<number, boolean>>({});
  const [applying, setApplying] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const { state, start, cancel } = useAiRun<BookingItem>((item, i) => setPicked((p) => ({ ...p, [i]: dayForItem(item, days) !== null })));

  function choose(f: File | null) {
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(f ? URL.createObjectURL(f) : null);
  }

  async function scan() {
    setResult(null);
    setPicked({});
    const form = new FormData();
    try {
      if (file) form.set("image", await shrink(file));
    } catch (e) {
      setResult({ ok: false, text: e instanceof Error ? e.message : "Could not read that image." });
      return;
    }
    if (text.trim()) form.set("text", text);
    await start(`/api/trips/${tripId}/ai/booking`, form);
  }

  async function apply() {
    setApplying(true);
    setResult(null);
    let added = 0;
    try {
      for (const [i, it] of state.items.entries()) {
        if (!picked[i]) continue;
        const dayId = dayForItem(it, days);
        const place = await postJson(`/api/trips/${tripId}/places`, { name: it.placeName, kind: PLACE_KIND[it.type], address: it.address ?? undefined, category: it.type, notes: bookingNote(it) || undefined, lat: null, lng: null });
        if (dayId) {
          const time = it.startLocal?.length === 16 ? zonedToIso(it.startLocal, timezone) : null;
          await postJson(`/api/trips/${tripId}/stops`, { dayId, placeId: place.id, plannedStart: time ?? undefined, note: [it.title, it.confirmationCode ? `Ref ${it.confirmationCode}` : null].filter(Boolean).join(" · ").slice(0, 480) });
        }
        added++;
      }
      setResult({ ok: true, text: `Added ${added} item${added === 1 ? "" : "s"} to the itinerary.` });
      router.refresh();
    } catch (e) {
      setResult({ ok: false, text: `${e instanceof Error ? e.message : "Something went wrong."} (${added} added before it stopped.)` });
    }
    setApplying(false);
  }

  const running = state.phase === "running";
  const chosen = Object.values(picked).filter(Boolean).length;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:items-start">
      <section className={`${panel} grid gap-4`} aria-labelledby="booking-h">
        <div>
          <h2 id="booking-h" className="text-xl font-semibold tracking-tight">Scan a booking</h2>
          <p className="mt-1 text-sm text-ink-soft text-pretty">A screenshot or photo of a flight, hotel or train confirmation. Each booking lands on the day it falls on.</p>
        </div>

        <label className="group relative flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border-2 border-dashed border-rule bg-ground p-4 text-center hover:border-sign has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-sign">
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => choose(e.target.files?.[0] ?? null)} disabled={running} className="sr-only" />
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- local blob preview
            <img src={preview} alt="The booking you chose" className="max-h-56 w-auto rounded-lg object-contain" />
          ) : (
            <>
              <span className="inline-flex size-12 items-center justify-center rounded-full bg-white text-sign ring-1 ring-rule">
                <Icon name="upload" className="size-6" />
              </span>
              <span className="text-base font-semibold">Choose a screenshot or photo</span>
              <span className="text-sm text-ink-soft">JPEG, PNG or WebP. For a PDF, screenshot it first.</span>
            </>
          )}
          {file && <span className="text-sm font-semibold text-sign group-hover:underline">Replace image</span>}
        </label>

        <label className={label}>
          Or paste the confirmation email
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder="Hotel name, check-in, reference…" className={area} />
        </label>

        <button className={primary} onClick={scan} disabled={running || (!file && !text.trim())}>
          <Icon name="ticket" className="size-5" />
          {running ? "Reading…" : "Read booking"}
        </button>
        <p className="text-sm text-ink-soft">AI can misread. Check each ticket before adding it.</p>
      </section>

      <div className="grid gap-4" aria-live="off">
        {state.phase === "running" && <RunProgress stages={BOOKING_STAGES} state={state} noun="booking" onCancel={cancel} />}
        {state.phase === "error" && (
          <p role="alert" className="rounded-xl border border-alert bg-white p-4 text-base text-alert">
            {state.error}
          </p>
        )}
        {state.phase === "idle" && state.items.length === 0 && !result && <EmptyHint icon="ticket" title="Your tickets will appear here" body="Each booking shows up as a ticket the moment the AI has read it, so you can tick the ones to keep." />}
        {state.phase === "done" && state.items.length === 0 && <EmptyHint icon="ticket" title="No bookings found" body="Try a clearer screenshot, or paste the confirmation text instead." />}

        {state.items.map((it, i) => (
          <TicketCard key={i} item={it} day={days.find((d) => d.id === dayForItem(it, days))} dayIndex={days.findIndex((d) => d.id === dayForItem(it, days))} checked={picked[i] ?? false} onToggle={(v) => setPicked((p) => ({ ...p, [i]: v }))} />
        ))}
        {running && <SkeletonCard />}

        {state.items.length > 0 && !running && (
          <div className="sticky bottom-3 flex flex-wrap items-center gap-3 rounded-xl border border-rule bg-white p-3 shadow-md">
            <button className={primary} onClick={apply} disabled={applying || chosen === 0}>
              <Icon name="check" className="size-5" />
              {applying ? "Adding…" : `Add ${chosen} to itinerary`}
            </button>
            {result && (
              <p role={result.ok ? "status" : "alert"} className={`text-base ${result.ok ? "text-ink" : "text-alert"}`}>
                {result.text}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// -------------------------------------------------------------------- videos
function VideoPanel({ tripId, timezone, baseCurrency, fx, days }: { tripId: string; timezone: string; baseCurrency: string; fx: Fx; days: AiDay[] }) {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [shots, setShots] = useState<File[]>([]);
  const [clip, setClip] = useState<{ name: string; frames: File[]; urls: string[]; durationSec: number } | null>(null);
  const [clipBusy, setClipBusy] = useState<string | null>(null);
  const [clipError, setClipError] = useState<string | null>(null);
  const clipUrls = useRef<string[]>([]);
  useEffect(() => () => clipUrls.current.forEach((u) => URL.revokeObjectURL(u)), []);
  const [dayId, setDayId] = useState(days[1]?.id ?? days[0]?.id ?? "");
  const [originId, setOriginId] = useState("");
  const [found, setFound] = useState<Record<number, Found | null>>({});
  const originRef = useRef<Origin | null>(null);
  const day = days.find((d) => d.id === dayId);
  const dayIdx = days.findIndex((d) => d.id === dayId);
  const lang = timezone === "Asia/Tokyo" ? "ja" : /Asia\/(Shanghai|Hong_Kong|Taipei|Macau)/.test(timezone) ? "zh" : undefined;

  const { state, start, cancel } = useAiRun<Spot, VideoMeta>((spot, i, meta) => {
    originRef.current = meta?.origin ?? null;
    void findOnGoogle(spot, meta?.origin ?? null).then((hit) => setFound((f) => ({ ...f, [i]: hit })));
  });
  const origin = state.meta?.origin ?? null;
  const video = state.meta?.video ?? null;
  const running = state.phase === "running";

  async function chooseClip(file: File | null) {
    clipUrls.current.forEach((u) => URL.revokeObjectURL(u));
    clipUrls.current = [];
    setClip(null);
    setClipError(null);
    if (!file) return;
    if (!isVideoFile(file)) return setClipError("That is not a video file. Choose an MP4, MOV or WebM.");
    setClipBusy("Looking through the video…");
    try {
      const r = await extractFrames(file, { count: 6, onProgress: (d, t) => setClipBusy(`Taking frames from the video: ${d} of ${t}`) });
      const urls = frameObjectUrls(r.frames);
      clipUrls.current = urls;
      setClip({ name: file.name, frames: r.frames, urls, durationSec: r.durationSec });
    } catch (e) {
      setClipError(e instanceof Error ? e.message : "Could not read that video.");
    }
    setClipBusy(null);
  }

  async function analyze() {
    setFound({});
    const form = new FormData();
    form.set("url", url);
    form.set("caption", caption);
    form.set("dayId", dayId);
    if (originId) form.set("originPlaceId", originId);
    try {
      for (const f of shots.slice(0, 3)) form.append("images", await shrink(f));
      for (const f of clip?.frames ?? []) form.append("images", f); // already small JPEGs from the video
    } catch {
      return;
    }
    await start(`/api/trips/${tripId}/ai/video`, form);
  }

  async function add(i: number) {
    const s = state.items[i];
    const f = found[i];
    const priceText = formatPrice(s.price, fx, baseCurrency);
    const notes = [s.recommendation, priceText && `Price: ${priceText}`, s.route?.steps.length ? `Getting there: ${s.route.steps.map((st) => st.text).join(" → ")}` : null, video?.url].filter(Boolean).join("\n").slice(0, 990);
    await postJson(`/api/trips/${tripId}/places`, { name: s.name, nameJa: s.nameLocal ?? undefined, kind: s.kind, category: s.category ?? undefined, address: f?.address ?? undefined, notes, lat: f?.lat ?? null, lng: f?.lng ?? null, dayId: dayId || undefined });
    router.refresh();
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:items-start">
      <section className={`${panel} grid gap-4`} aria-labelledby="video-h">
        <div>
          <h2 id="video-h" className="text-xl font-semibold tracking-tight">Find places from a short video</h2>
          <p className="mt-1 text-sm text-ink-soft text-pretty">Paste a TikTok or YouTube Shorts link. Places come back planned from where you stay that day.</p>
        </div>
        <label className={label}>
          Video link
          <span className="relative">
            <Icon name="link" className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-ink-soft" />
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="youtube.com/shorts/… or tiktok.com/@…" className={`${field} pl-10`} inputMode="url" />
          </span>
        </label>
        <label className={label}>
          Caption (optional)
          <textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={2} placeholder="Paste it if the link gives us little" className={area} />
        </label>
        <label className={label}>
          Screenshots from the video (optional, up to 3)
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={(e) => setShots(Array.from(e.target.files ?? []).slice(0, 3))} className="text-sm font-normal" />
        </label>
        <div className="grid gap-2">
          <label className={label}>
            Or upload the video itself
            <input type="file" accept="video/*" onChange={(e) => void chooseClip(e.target.files?.[0] ?? null)} disabled={running || !!clipBusy} className="text-sm font-normal" />
          </label>
          <p className="text-sm text-ink-soft text-pretty">Best for TikTok: save the video, then choose it here. We pick a few frames in your browser; the video file itself is not uploaded.</p>
          {clipBusy && <p role="status" className="text-sm font-semibold text-sign">{clipBusy}</p>}
          {clipError && <p role="alert" className="text-sm text-alert">{clipError}</p>}
          {clip && (
            <div>
              <ul className="flex gap-1.5 overflow-x-auto pb-1" aria-label={`${clip.frames.length} frames from ${clip.name}`}>
                {clip.urls.map((u, i) => (
                  <li key={u} className="shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
                    <img src={u} alt={`Frame ${i + 1}`} className="h-24 w-auto rounded-md bg-ground object-cover" />
                  </li>
                ))}
              </ul>
              <p className="text-sm text-ink-soft">{clip.frames.length} frames from {Math.round(clip.durationSec)}s of video.</p>
            </div>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <label className={label}>
            Which day?
            <select className={field} value={dayId} onChange={(e) => { setDayId(e.target.value); setOriginId(""); }}>
              {days.map((d, i) => <option key={d.id} value={d.id}>{dayLabel(d, i)}</option>)}
            </select>
          </label>
          <label className={label}>
            Starting from
            <select className={field} value={originId} onChange={(e) => setOriginId(e.target.value)}>
              <option value="">Day&apos;s hotel (or first stop)</option>
              {(day?.places ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        </div>
        <button className={primary} onClick={analyze} disabled={running || !!clipBusy || (!url.trim() && !caption.trim() && shots.length === 0 && !clip)}>
          <Icon name="pin" className="size-5" />
          {running ? "Finding places…" : "Find places"}
        </button>
      </section>

      <div className="grid gap-4">
        {(video || origin) && (
          <div className="rise-in grid overflow-hidden rounded-xl border border-rule bg-panel sm:grid-cols-[14rem_1fr]">
            {video?.thumbnail && (
              <div className="relative aspect-video bg-[#0b2a4a] sm:aspect-auto">
                {/* eslint-disable-next-line @next/next/no-img-element -- remote video thumbnail */}
                <img src={video.thumbnail} alt="" referrerPolicy="no-referrer" className="size-full object-cover" onError={(e) => (e.currentTarget.style.display = "none")} />
                <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center bg-gradient-to-t from-black/45 to-transparent">
                  <span className="inline-flex size-12 items-center justify-center rounded-full bg-white/95 text-ink"><Icon name="play" className="size-6" /></span>
                </span>
              </div>
            )}
            <div className="min-w-0 p-4 sm:p-5">
              {video && <p className="text-lg font-semibold tracking-tight text-balance">{video.title ?? "Short video"}</p>}
              {video?.author && <p className="text-sm text-ink-soft">{video.author} · {video.source === "tiktok" ? "TikTok" : "YouTube"}</p>}
              <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-sign">
                <Icon name="pin" className="size-4" />
                {origin ? `Planning from ${origin.name}${day ? ` · ${dayLabel(day, dayIdx)}` : ""}` : "No hotel or stop on that day: directions start from the city centre"}
              </p>
            </div>
          </div>
        )}
        {state.meta?.evidence && <Evidence items={state.meta.evidence} />}
        {state.phase !== "running" && video?.source === "youtube" && state.meta?.evidence?.some((e) => e.id === "transcript" && !e.ok && e.detail !== "checking") && (
          <p className="rounded-xl border border-rule bg-panel p-4 text-base text-pretty">
            <span className="font-semibold">Want it to use what is said?</span> On the YouTube page, open the description and choose Show transcript, copy it, and paste it into the Caption box. Or save the video and use &ldquo;Or upload the video itself&rdquo; for on-screen text.
          </p>
        )}
        {state.phase === "running" && <RunProgress stages={VIDEO_STAGES} state={state} noun="place" onCancel={cancel} />}
        {state.phase === "error" && (
          <p role="alert" className="rounded-xl border border-alert bg-white p-4 text-base text-alert">
            {state.error}
          </p>
        )}
        {state.phase === "idle" && state.items.length === 0 && <EmptyHint icon="landmark" title="Places will appear here" body="Each one arrives with a photo, a price estimate, and step-by-step directions from where you are staying." />}
        {state.phase === "done" && state.items.length === 0 && <EmptyHint icon="landmark" title="No identifiable places" body={[state.summary, state.caveats].filter(Boolean).join(" ") || "Nothing in what we could see or hear names a specific place. Paste the caption or add screenshots or the video file."} />}

        <div className="grid gap-5 xl:grid-cols-2">
          {state.items.map((s, i) => {
            const f = found[i];
            const km = f && origin?.lat != null && origin.lng != null ? metres({ lat: origin.lat, lng: origin.lng }, f) / 1000 : null;
            return <SpotCard key={i} spot={s} price={formatPrice(s.price, fx, baseCurrency)} found={f} originName={origin?.name ?? null} km={km} lang={lang} dayLabel={day ? `Day ${dayIdx + 1}` : null} directionsUrl={directionsUrl(s, f, origin)} onAdd={() => add(i)} />;
          })}
          {running && <SkeletonCard tall />}
        </div>
        {state.phase === "done" && state.items.length > 0 && (state.summary || state.caveats) && <p className="text-sm text-ink-soft text-pretty">{[state.summary, state.caveats].filter(Boolean).join(" ")}</p>}
      </div>
    </div>
  );
}

function EmptyHint({ icon, title, body }: { icon: "ticket" | "landmark"; title: string; body: string }) {
  return (
    <div className="flex items-start gap-4 rounded-xl border border-dashed border-rule bg-panel p-5">
      <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-ground text-sign">
        <Icon name={icon} className="size-6" />
      </span>
      <div>
        <p className="text-lg font-semibold">{title}</p>
        <p className="mt-0.5 text-base text-ink-soft text-pretty">{body}</p>
      </div>
    </div>
  );
}
