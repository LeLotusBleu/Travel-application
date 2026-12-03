"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RunProgress, type StageDef } from "./ai/Progress";
import { useAiRun } from "./ai/useAiRun";
import type { PlanPlace } from "@/lib/ai/trip-from-image";

const STAGES: StageDef[] = [
  { id: "read", label: "Reading", doing: "Reading the picture" },
  { id: "ai", label: "Planning", doing: "Working out the days" },
  { id: "create", label: "Creating", doing: "Creating your trip" },
  { id: "pin", label: "Pinning", doing: "Finding each place on the map" },
];

export function ImportTripForm() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { state, start, cancel } = useAiRun<PlanPlace, { tripId?: string }>();
  const running = state.phase === "running";

  async function readPicture(file: File) {
    setError(null);
    const form = new FormData();
    form.append("image", file);
    await start("/api/trips/import/image", form);
  }

  const tripId = state.meta?.tripId;
  useEffect(() => {
    if (state.phase === "done" && tripId) {
      router.push(`/trips/${tripId}`);
      router.refresh();
    }
  }, [state.phase, tripId, router]);

  async function importFile(file: File) {
    setFileName(file.name);
    setBusy(true);
    setError(null);
    const res = await fetch("/api/trips/import", { method: "POST", headers: { "content-type": "application/json" }, body: await file.text() });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
    if (!res.ok) return setError(body.error ?? `Import failed (${res.status})`);
    router.push(`/trips/${body.id}`);
    router.refresh();
  }

  return (
    <section
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f && !busy && !running) void (f.type.startsWith("image/") ? readPicture(f) : importFile(f));
      }}
      className={`rounded-2xl border-2 border-dashed p-5 text-center sm:p-6 ${over ? "border-sign bg-ground" : "border-rule bg-panel"}`}
    >
      <span aria-hidden="true" className="mx-auto flex size-12 items-center justify-center rounded-full bg-ground text-ink">
        <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 16V5M7.5 9.5 12 5l4.5 4.5M5 16v2.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V16" />
        </svg>
      </span>
      <h2 className="mt-3 text-lg font-semibold">Start a new trip</h2>
      <p className="mx-auto mt-1 max-w-md text-base text-ink-soft">
        Upload a JSON itinerary with your hotels, places, days and costs. You become Traveler 1; link the others later from the Finances tab.
      </p>

      <input ref={fileRef} id="trip-file" type="file" accept="application/json,.json" className="sr-only" disabled={busy} onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} />
      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        <label
          htmlFor="trip-file"
          className={`inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg bg-ink px-5 text-base font-semibold text-white hover:bg-sign-deep focus-within:outline-3 has-[:focus-visible]:outline ${busy ? "pointer-events-none opacity-60" : ""}`}
        >
          {busy ? "Importing…" : "Choose a JSON file"}
        </label>
        <a href="/trip-template.json" download className="inline-flex min-h-11 items-center px-2 text-base font-semibold text-sign underline underline-offset-2">
          Download the template
        </a>
      </div>
      <p className="mt-2 text-sm text-ink-soft" aria-live="polite">
        {busy && fileName ? `Importing ${fileName}…` : "or drop a file here"}
      </p>
      {error && (
        <p role="alert" className="mx-auto mt-3 max-w-xl text-left text-base font-medium whitespace-pre-line text-alert">
          {error}
        </p>
      )}

      <div className="mx-auto mt-5 max-w-xl border-t border-rule pt-5 text-left">
        <h3 className="text-base font-semibold">Or start from a picture</h3>
        <p className="mt-1 text-base text-ink-soft">A screenshot or photo of an itinerary, blog plan or booking summary. We read the days, hotels and places, build the trip and pin the places on the map.</p>
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" aria-label="Itinerary picture" disabled={running || busy} className="mt-3 text-sm" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void readPicture(f); }} />
        {running && (
          <div className="mt-3">
            <RunProgress stages={STAGES} state={state} noun="place" onCancel={cancel} />
            {state.items.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Places found so far">
                {state.items.map((p) => (
                  <li key={p.key} className="rise-in rounded-full border border-rule bg-ground px-3 py-1 text-sm">
                    {p.name}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {state.phase === "error" && <p role="alert" className="mt-2 text-base font-medium text-alert">{state.error}</p>}
      </div>
    </section>
  );
}
