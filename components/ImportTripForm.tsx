"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./ai/icons";
import { RunProgress, type StageDef } from "./ai/Progress";
import { useAiRun } from "./ai/useAiRun";
import type { PlanPlace } from "@/lib/ai/trip-from-image";
import { MAX_IMAGE_BYTES, MAX_TEXT_CHARS } from "@/lib/ai/trip-prompt";

type Mode = "describe" | "picture" | "file";

const TABS: { id: Mode; label: string }[] = [
  { id: "describe", label: "Describe it" },
  { id: "picture", label: "Upload a picture" },
  { id: "file", label: "Upload a file" },
];

const STAGES: Record<"describe" | "picture", StageDef[]> = {
  describe: [
    { id: "read", label: "Reading", doing: "Reading your description" },
    { id: "ai", label: "Planning", doing: "Drafting the days" },
    { id: "create", label: "Creating", doing: "Creating your trip" },
    { id: "pin", label: "Pinning", doing: "Finding each place on the map" },
  ],
  picture: [
    { id: "read", label: "Reading", doing: "Reading the picture" },
    { id: "ai", label: "Planning", doing: "Working out the days" },
    { id: "create", label: "Creating", doing: "Creating your trip" },
    { id: "pin", label: "Pinning", doing: "Finding each place on the map" },
  ],
};

const EXAMPLES = [
  "5 days in Tokyo and Kyoto in March, 2 people, love ramen and temples",
  "Family week in Osaka with a day at Universal Studios",
  "Quiet 4-day trip to Kanazawa and Takayama, gardens and old streets",
  "Long weekend in Fukuoka, food stalls and a day trip to Nagasaki",
];

const PRIMARY = "inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-ink px-6 text-base font-semibold text-white hover:bg-sign-deep disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto";

export function ImportTripForm() {
  const router = useRouter();
  const uid = useId();
  const tabRefs = useRef<Record<Mode, HTMLButtonElement | null>>({ describe: null, picture: null, file: null });
  const textRef = useRef<HTMLTextAreaElement>(null);
  const jsonRef = useRef<HTMLInputElement>(null);
  const picRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<Mode>("describe");
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState<{ file: File; url: string } | null>(null);
  const picture = chosen?.file ?? null;
  const previewUrl = chosen?.url ?? null;
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [runMode, setRunMode] = useState<"describe" | "picture">("describe");
  const { state, start, cancel } = useAiRun<PlanPlace, { tripId?: string }>();
  const running = state.phase === "running";
  const locked = running || busy;

  useEffect(() => () => { if (chosen) URL.revokeObjectURL(chosen.url); }, [chosen]);

  const tripId = state.meta?.tripId;
  useEffect(() => {
    if (state.phase === "done" && tripId) {
      router.push(`/trips/${tripId}`);
      router.refresh();
    }
  }, [state.phase, tripId, router]);

  const trimmed = text.trim();
  const tooLong = text.length > MAX_TEXT_CHARS;

  async function draft() {
    if (!trimmed || tooLong || locked) return;
    setError(null);
    setRunMode("describe");
    const form = new FormData();
    form.append("text", trimmed);
    await start("/api/trips/import/ai", form);
  }

  async function build() {
    if (!picture || locked) return;
    setError(null);
    setRunMode("picture");
    const form = new FormData();
    form.append("image", picture);
    await start("/api/trips/import/ai", form);
  }

  function choosePicture(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) return setError("That is not a picture we can read. Use a JPEG, PNG, WebP or GIF (for a PDF, screenshot it first).");
    if (file.size > MAX_IMAGE_BYTES) return setError("That picture is too large (limit 4 MB). Try a smaller screenshot.");
    setError(null);
    setChosen({ file, url: URL.createObjectURL(file) });
    setMode("picture");
  }

  async function importFile(file: File) {
    setMode("file");
    setFileName(file.name);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/trips/import", { method: "POST", headers: { "content-type": "application/json" }, body: await file.text() });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return setError(body.error ?? `Import failed (${res.status})`);
      router.push(`/trips/${body.id}`);
      router.refresh();
    } catch {
      setError("Could not read that file. Check your connection and try again.");
    } finally {
      setBusy(false);
      if (jsonRef.current) jsonRef.current.value = "";
    }
  }

  function selectMode(next: Mode, focus = false) {
    if (locked) return;
    setMode(next);
    setError(null);
    if (focus) tabRefs.current[next]?.focus();
  }

  function onTabKey(e: KeyboardEvent, i: number) {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    const to = e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : step ? (i + step + TABS.length) % TABS.length : -1;
    if (to < 0) return;
    e.preventDefault();
    selectMode(TABS[to].id, true);
  }

  const onDrop = useCallback(
    (f: File | undefined) => {
      if (!f || locked) return;
      if (f.type.startsWith("image/")) choosePicture(f);
      else void importFile(f);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locked],
  );

  const progress = running && (
    <div className="mt-4">
      <RunProgress stages={STAGES[runMode]} state={state} noun="place" onCancel={cancel} />
      {state.items.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Places found so far">
          {state.items.map((p) => (
            <li key={p.key} className="rise-in rounded-full border border-rule bg-ground px-3 py-1 text-sm">
              {p.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
  const runError = state.phase === "error" && state.error ? state.error : null;
  const shownError = error ?? runError;
  const errorBox = shownError && (
    <p role="alert" className="mt-4 rounded-lg border border-alert px-3 py-2 text-left text-base font-medium whitespace-pre-line text-alert">
      {shownError}
    </p>
  );

  return (
    <section
      aria-labelledby={`${uid}-h`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!locked) setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onDrop(e.dataTransfer.files?.[0]);
      }}
      className={`rounded-2xl border bg-panel p-4 sm:p-6 ${over ? "border-sign ring-2 ring-sign" : "border-rule"}`}
    >
      <h2 id={`${uid}-h`} className="text-xl font-semibold tracking-tight">
        Start a new trip
      </h2>
      <p className="mt-1 text-base text-ink-soft">Tell us about your trip and we build the day-by-day plan.</p>

      <div role="tablist" aria-label="How do you want to start?" className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-ground p-1">
        {TABS.map((t, i) => {
          const on = mode === t.id;
          return (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[t.id] = el;
              }}
              id={`${uid}-tab-${t.id}`}
              role="tab"
              type="button"
              aria-selected={on}
              aria-controls={`${uid}-panel-${t.id}`}
              aria-disabled={locked && !on}
              tabIndex={on ? 0 : -1}
              onClick={() => selectMode(t.id)}
              onKeyDown={(e) => onTabKey(e, i)}
              className={`min-h-11 rounded-lg px-2 text-center text-sm leading-tight font-semibold ${on ? "bg-ink text-white" : "text-ink hover:bg-panel"} ${locked && !on ? "opacity-50" : ""}`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ---- Describe it */}
      <div role="tabpanel" id={`${uid}-panel-describe`} aria-labelledby={`${uid}-tab-describe`} hidden={mode !== "describe"} className="mt-4">
        <label htmlFor={`${uid}-text`} className="text-base font-semibold">
          Where do you want to go?
        </label>
        <textarea
          ref={textRef}
          id={`${uid}-text`}
          value={text}
          readOnly={locked}
          rows={5}
          aria-describedby={`${uid}-count`}
          aria-invalid={tooLong}
          placeholder="5 days in Tokyo and Kyoto in March, 2 people, love ramen and temples"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              void draft();
            }
          }}
          className="mt-2 block min-h-32 w-full resize-y rounded-lg border border-rule bg-panel px-3 py-2 text-base text-ink placeholder:text-ink-soft read-only:bg-ground"
        />
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 text-sm text-ink-soft">
          <span>Add dates, who is going and what you love. Dates are optional.</span>
          <span id={`${uid}-count`} className={tooLong ? "font-semibold text-alert" : ""}>
            {text.length.toLocaleString("en")} / {MAX_TEXT_CHARS.toLocaleString("en")}
          </span>
        </div>

        {!locked && (
          <div className="mt-3">
            <p className="text-sm font-semibold text-ink-soft" id={`${uid}-ex`}>
              Try an example
            </p>
            <ul aria-labelledby={`${uid}-ex`} className="mt-1 flex flex-wrap gap-2">
              {EXAMPLES.map((ex) => (
                <li key={ex}>
                  <button
                    type="button"
                    onClick={() => {
                      setText(ex);
                      setError(null);
                      textRef.current?.focus();
                    }}
                    className="inline-flex min-h-11 items-center rounded-full border border-rule bg-panel px-4 py-2 text-left text-sm leading-snug hover:border-ink-soft"
                  >
                    {ex}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-4">
          <button type="button" className={PRIMARY} disabled={!trimmed || tooLong || locked} onClick={() => void draft()}>
            {running && runMode === "describe" ? "Drafting…" : "Draft my trip"}
          </button>
          <p className="mt-2 text-sm text-ink-soft">We&apos;ll draft the days, pin the places on the map and open your trip. Takes about a minute. Press Ctrl+Enter to send.</p>
        </div>
        {mode === "describe" && runMode === "describe" && progress}
        {mode === "describe" && errorBox}
      </div>

      {/* ---- Upload a picture */}
      <div role="tabpanel" id={`${uid}-panel-picture`} aria-labelledby={`${uid}-tab-picture`} hidden={mode !== "picture"} className="mt-4">
        <input ref={picRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" tabIndex={-1} aria-label="Itinerary picture" disabled={locked} onChange={(e) => { choosePicture(e.target.files?.[0]); e.target.value = ""; }} />
        {picture && previewUrl ? (
          <div className="flex items-center gap-3 rounded-xl border border-rule bg-ground p-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
            <img src={previewUrl} alt="Your chosen picture" className="size-20 shrink-0 rounded-lg border border-rule bg-panel object-cover" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold">{picture.name}</p>
              <p className="text-sm text-ink-soft">{(picture.size / 1_000_000).toFixed(1)} MB</p>
              {!locked && (
                <button type="button" onClick={() => picRef.current?.click()} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-sign underline underline-offset-2">
                  Choose a different picture
                </button>
              )}
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => picRef.current?.click()} className={`flex min-h-40 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center hover:border-ink-soft ${over ? "border-sign bg-ground" : "border-rule"}`}>
            <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-full bg-ground text-ink">
              <Icon name="image" className="size-6" />
            </span>
            <span className="text-base font-semibold">Drop a screenshot or photo here, or choose one</span>
            <span className="text-sm text-ink-soft">An itinerary, blog plan or booking summary. JPEG, PNG, WebP or GIF up to 4 MB.</span>
          </button>
        )}
        <div className="mt-4">
          <button type="button" className={PRIMARY} disabled={!picture || locked} onClick={() => void build()}>
            {running && runMode === "picture" ? "Building…" : "Build my trip"}
          </button>
          <p className="mt-2 text-sm text-ink-soft">We&apos;ll read the days and places, pin them on the map and open your trip.</p>
        </div>
        {mode === "picture" && runMode === "picture" && progress}
        {mode === "picture" && errorBox}
      </div>

      {/* ---- Upload a file */}
      <div role="tabpanel" id={`${uid}-panel-file`} aria-labelledby={`${uid}-tab-file`} hidden={mode !== "file"} className="mt-4">
        <input ref={jsonRef} id={`${uid}-json`} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-label="JSON itinerary file" disabled={locked} onChange={(e) => e.target.files?.[0] && void importFile(e.target.files[0])} />
        <button type="button" disabled={locked} onClick={() => jsonRef.current?.click()} className={`flex min-h-40 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center hover:border-ink-soft disabled:opacity-60 ${over ? "border-sign bg-ground" : "border-rule"}`}>
          <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-full bg-ground text-ink">
            <Icon name="upload" className="size-6" />
          </span>
          <span className="text-base font-semibold">{busy ? `Importing ${fileName ?? "file"}…` : "Choose a JSON file, or drop it here"}</span>
          <span className="text-sm text-ink-soft">Hotels, places, days and costs in our template format.</span>
        </button>
        <p className="mt-3 text-sm text-ink-soft">
          We&apos;ll create the trip and open it. You become Traveler 1; link the others later from the Finances tab.{" "}
          <a href="/trip-template.json" download className="inline-flex min-h-11 items-center font-semibold text-sign underline underline-offset-2">
            Download the template
          </a>
        </p>
        {mode === "file" && errorBox}
      </div>
    </section>
  );
}

