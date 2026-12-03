import { Icon } from "./icons";
import type { RunState } from "./useAiRun";

export type StageDef = { id: string; label: string; doing: string };

/**
 * Live feedback while the AI works: a stepper (done / now / next), an elapsed counter, and what the
 * model is doing right now. Announced politely to screen readers; the stepper itself is visual.
 */
export function RunProgress({ stages, state, noun, onCancel }: { stages: StageDef[]; state: Pick<RunState<unknown, unknown>, "phase" | "stage" | "chars" | "thinking" | "items" | "elapsed">; noun: string; onCancel: () => void }) {
  const idx = Math.max(0, stages.findIndex((s) => s.id === state.stage));
  const found = state.items.length;
  const status =
    state.stage === "ai"
      ? state.thinking
        ? "The AI is thinking it through"
        : `The AI is writing: ${found} ${noun}${found === 1 ? "" : "s"} so far`
      : (stages[idx]?.doing ?? "Starting");

  return (
    <div className="rounded-xl border border-rule bg-panel p-4" aria-busy={state.phase === "running"}>
      <ol className="flex flex-wrap gap-x-5 gap-y-2" aria-hidden="true">
        {stages.map((s, i) => {
          const done = i < idx;
          const now = i === idx;
          return (
            <li key={s.id} className={`flex items-center gap-2 text-sm font-semibold ${done || now ? "text-ink" : "text-ink-soft"}`}>
              <span className={`inline-flex size-6 items-center justify-center rounded-full border-2 text-xs ${done ? "border-ink bg-ink text-white" : now ? "pulse-ring border-sign bg-panel text-sign" : "border-rule bg-panel"}`}>
                {done ? <Icon name="check" className="size-3.5" /> : i + 1}
              </span>
              {s.label}
            </li>
          );
        })}
      </ol>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p role="status" aria-live="polite" className="text-base text-ink">
          {status}
          <span className="text-ink-soft"> · {state.elapsed}s</span>
          {state.stage === "ai" && !state.thinking && <span className="text-ink-soft"> · {state.chars.toLocaleString("en")} characters</span>}
        </p>
        <button type="button" onClick={onCancel} className="inline-flex min-h-11 items-center rounded-lg border border-rule px-3 text-sm font-semibold hover:border-ink-soft">
          Cancel
        </button>
      </div>
      {state.elapsed >= 25 && state.stage === "ai" && <p className="mt-2 text-sm text-ink-soft">This one is taking longer than usual. Reasoning models can need up to a minute.</p>}
    </div>
  );
}

/** A placeholder with the shape of the thing that is about to arrive. */
export function SkeletonCard({ tall = false }: { tall?: boolean }) {
  return (
    <div aria-hidden="true" className="overflow-hidden rounded-xl border border-rule bg-panel">
      <div className={`relative bg-ground ${tall ? "aspect-[16/9]" : "h-24"}`}>
        <div className="shimmer absolute inset-0" />
      </div>
      <div className="grid gap-3 p-4">
        <div className="h-6 w-2/3 rounded bg-ground" />
        <div className="h-4 w-1/3 rounded bg-ground" />
        <div className="h-4 w-full rounded bg-ground" />
        <div className="h-4 w-5/6 rounded bg-ground" />
      </div>
    </div>
  );
}
