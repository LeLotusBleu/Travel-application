"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

export function ImportTripForm() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(text: string) {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/trips/import", { method: "POST", headers: { "content-type": "application/json" }, body: text });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(body.error ?? `Import failed (${res.status})`);
    router.push(`/trips/${body.id}`);
    router.refresh();
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    await send(await file.text());
    if (fileRef.current) fileRef.current.value = "";
  }

  return (
    <section className="rounded-xl border border-dashed border-stone-300 bg-white p-4">
      <h2 className="font-medium">Create a trip from an itinerary file</h2>
      <p className="mt-1 text-sm text-stone-600">
        Upload a JSON itinerary (hotels, places, days, costs). You become Traveler 1; link Traveler 2 later from the Finances tab.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <input ref={fileRef} type="file" accept="application/json,.json" onChange={onFile} disabled={busy} className="text-sm" />
        {busy && <span className="text-sm text-stone-600">Importing…</span>}
      </div>
      {error && <p role="alert" className="mt-2 whitespace-pre-line text-sm text-red-600">{error}</p>}
    </section>
  );
}
