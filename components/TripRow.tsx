"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

/** A trip card with a two-step delete: tap the bin, then confirm. `children` is the link into the trip. */
export function TripRow({ tripId, name, canDelete, children }: { tripId: string; name: string; canDelete: boolean; children: ReactNode }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/trips/${tripId}`, { method: "DELETE" });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(body.error ?? `Could not delete (${res.status})`);
    router.refresh();
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-rule bg-panel shadow-sm">
      <div className="flex items-stretch">
        <div className="min-w-0 flex-1">{children}</div>
        {canDelete && (
          <button
            type="button"
            onClick={() => setConfirming((c) => !c)}
            aria-label={`Delete ${name}`}
            aria-expanded={confirming}
            className="flex w-12 shrink-0 items-center justify-center border-l border-rule text-ink-soft hover:bg-ground hover:text-alert"
          >
            <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 6h12M8 6V4h4v2M6 6l.7 9.500A1 1 0 0 0 7.700 16h4.600a1 1 0 0 0 1-.9L14 6M8.500 9v4M11.500 9v4" />
            </svg>
          </button>
        )}
      </div>
      {confirming && (
        <div className="space-y-3 border-t border-rule bg-ground p-4">
          <p className="text-base text-ink">
            Delete <strong className="font-semibold">{name}</strong>? Its itinerary, places and costs are removed for every traveller. This cannot be undone.
          </p>
          {error && (
            <p role="alert" className="text-base font-medium text-alert">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={remove} disabled={busy} className="min-h-11 rounded-lg bg-alert px-5 text-base font-semibold text-white disabled:opacity-60">
              {busy ? "Deleting…" : "Delete trip"}
            </button>
            <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="min-h-11 rounded-lg border border-rule bg-panel px-5 text-base font-semibold text-ink">
              Keep it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
