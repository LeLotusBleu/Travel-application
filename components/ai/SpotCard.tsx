"use client";

import { useState } from "react";
import { colourFor } from "../MapView";
import type { RouteStep, Spot } from "@/lib/ai/schemas";
import { Icon, type IconName } from "./icons";
import { MiniMap } from "./MiniMap";

export type Found = { lat: number; lng: number; address: string | null; rating: number | null; ratings: number | null; price: number | null; url: string | null; photo: string | null };

const MODE_ICON: Record<RouteStep["mode"], IconName> = { walk: "walk", train: "train", bus: "bus", express: "train", taxi: "taxi", other: "arrow" };
const MODE_LABEL: Record<RouteStep["mode"], string> = { walk: "Walk", train: "Metro / rail", bus: "Bus", express: "Express", taxi: "Taxi / ride-hail", other: "Go" };
const colour = (mode: RouteStep["mode"]) => (mode === "taxi" || mode === "other" ? "#3a4a5c" : colourFor(mode));

const CONFIDENCE = { high: "Name is stated", medium: "Strongly implied", low: "A guess: check it" } as const;

/**
 * One recommended place: a photo, what it is, the facts that decide whether to go (price, best time, distance),
 * how to get there from where you stay, and one clear action.
 * `found` is undefined while Google is still being asked, null when it had nothing.
 */
export function SpotCard({ spot, price, found, originName, km, lang, dayLabel, directionsUrl, onAdd }: { spot: Spot; price: string | null; found: Found | null | undefined; originName: string | null; km: number | null; lang: string | undefined; dayLabel: string | null; directionsUrl: string; onAdd: () => Promise<void> }) {
  const [add, setAdd] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [imgFailed, setImgFailed] = useState(false);
  const photo = found?.photo && !imgFailed ? found.photo : null;
  const loadingPhoto = found === undefined;

  async function click() {
    setAdd("busy");
    try {
      await onAdd();
      setAdd("done");
    } catch {
      setAdd("error");
    }
  }

  return (
    <article className="rise-in flex flex-col overflow-hidden rounded-xl border border-rule bg-panel">
      <figure className="relative aspect-[16/9] overflow-hidden bg-[#0b2a4a]">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- Google-hosted photo URL, not a static asset
          <img src={photo} alt={`${spot.name}, from Google Maps`} loading="lazy" referrerPolicy="no-referrer" onError={() => setImgFailed(true)} className="size-full object-cover" />
        ) : (
          <div aria-hidden={found ? undefined : "true"} className="relative flex size-full items-center justify-center bg-gradient-to-b from-[#0b2a4a] via-[#0a5a9c] to-[#ffb36b]">
            <Icon name={spot.kind === "restaurant" ? "utensils" : "landmark"} className="size-16 text-white/85" />
            {found && <MiniMap lat={found.lat} lng={found.lng} label={spot.name} />}
            {loadingPhoto && <div className="shimmer absolute inset-0" />}
          </div>
        )}
        <figcaption className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-sm font-semibold text-ink">
            <Icon name={spot.kind === "restaurant" ? "utensils" : "landmark"} className="size-4" />
            {spot.kind === "restaurant" ? "Eat" : "See"}
            {spot.category ? <span className="font-normal text-ink-soft"> · {spot.category}</span> : null}
          </span>
          {found?.rating ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-sm font-semibold tabular-nums text-ink">
              <Icon name="star" className="size-4 fill-signal stroke-ink" />
              {found.rating.toFixed(1)}
              {found.ratings ? <span className="font-normal text-ink-soft">({found.ratings.toLocaleString("en")})</span> : null}
            </span>
          ) : null}
        </figcaption>
      </figure>

      <div className="grid flex-1 content-start gap-4 p-4 sm:p-5">
        <header>
          <h3 className="text-xl font-semibold tracking-tight text-balance">{spot.name}</h3>
          {spot.nameLocal && (
            <p lang={lang} className="text-base text-ink-soft">
              {spot.nameLocal}
            </p>
          )}
          {spot.city && <p className="mt-0.5 text-sm text-ink-soft">{spot.city}</p>}
        </header>

        <p className="max-w-prose text-base text-pretty">{spot.recommendation}</p>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          {price && <Fact icon="coins" label="Price (estimate)" value={price} />}
          {spot.bestTime && <Fact icon="clock" label="Best time" value={spot.bestTime} />}
          {km != null && <Fact icon="pin" label={originName ? `From ${originName}` : "Distance"} value={`${km.toFixed(1)} km straight line`} />}
          {found?.price ? <Fact icon="coins" label="Google price level" value={"$".repeat(found.price)} /> : null}
        </dl>

        {spot.route && spot.route.steps.length > 0 && (
          <section aria-label="Getting there">
            <h4 className="flex flex-wrap items-baseline justify-between gap-x-3 text-base font-semibold">
              <span>Getting there</span>
              <span className="text-sm font-normal text-ink-soft tabular-nums">
                {spot.route.totalMinutes != null ? `about ${spot.route.totalMinutes} min` : "time varies"}
                {spot.route.costEstimate ? ` · ${spot.route.costEstimate}` : ""}
              </span>
            </h4>
            <ol className="mt-2">
              {spot.route.steps.map((s, i, all) => (
                <li key={i} className="relative grid grid-cols-[1.75rem_1fr_auto] gap-x-3 pb-3 last:pb-0">
                  <span aria-hidden="true" className="relative flex justify-center">
                    <span className="mt-1 inline-flex size-7 items-center justify-center rounded-full text-white" style={{ background: colour(s.mode) }}>
                      <Icon name={MODE_ICON[s.mode]} className="size-4" />
                    </span>
                    {i < all.length - 1 && (
                      <span className="absolute top-9 -bottom-2 w-1 rounded-full" style={{ background: s.mode === "walk" ? `repeating-linear-gradient(to bottom, ${colour("walk")} 0 3px, transparent 3px 7px)` : colour(s.mode) }} />
                    )}
                  </span>
                  <span className="text-base text-pretty">
                    <span className="sr-only">{MODE_LABEL[s.mode]}: </span>
                    {s.text}
                  </span>
                  <span className="text-sm text-ink-soft tabular-nums">{s.minutes != null ? `${s.minutes} min` : ""}</span>
                </li>
              ))}
            </ol>
            <p className="mt-2 text-sm text-ink-soft">AI estimate from general knowledge, not live timetables.</p>
          </section>
        )}

        <details className="text-sm text-ink-soft">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-ink hover:text-sign">Why this match</summary>
          <p className="text-pretty">{spot.evidence}</p>
          <p className={`mt-1 font-semibold ${spot.confidence === "low" ? "text-alert" : ""}`}>{CONFIDENCE[spot.confidence]}</p>
        </details>
      </div>

      <footer className="flex flex-wrap items-center gap-2 border-t border-rule p-4 sm:px-5">
        <button type="button" onClick={click} disabled={add === "busy" || add === "done"} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-ink px-4 text-sm font-semibold text-white hover:bg-sign-deep disabled:opacity-60">
          <Icon name={add === "done" ? "check" : "pin"} className="size-4" />
          {add === "done" ? "Added" : add === "busy" ? "Adding…" : dayLabel ? `Add to ${dayLabel}` : "Add to trip"}
        </button>
        <a href={directionsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-rule bg-panel px-3 text-sm font-semibold hover:border-ink-soft">
          <Icon name="arrow" className="size-4" />
          Directions
        </a>
        {found?.url && (
          <a href={found.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-sign underline-offset-4 hover:underline">
            Google Maps
          </a>
        )}
        {add === "error" && <span role="alert" className="text-sm text-alert">Could not add it. Try again.</span>}
      </footer>
    </article>
  );
}

function Fact({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <Icon name={icon} className="mt-0.5 size-4 text-ink-soft" />
      <div className="min-w-0">
        <dt className="text-ink-soft">{label}</dt>
        <dd className="font-semibold text-pretty tabular-nums">{value}</dd>
      </div>
    </div>
  );
}
