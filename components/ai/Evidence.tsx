import { Icon } from "./icons";

export type EvidenceItem = { id: string; label: string; ok: boolean; detail?: string };

/**
 * "What we looked at": which parts of the video the answer is based on, so a result built from a caption
 * alone is visibly different from one built from what is said and shown.
 */
export function Evidence({ items }: { items: EvidenceItem[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-label="What we looked at" className="rise-in rounded-xl border border-rule bg-panel p-4">
      <h3 className="text-base font-semibold">What we looked at</h3>
      <ul className="mt-2 flex flex-wrap gap-2">
        {items.map((e) => (
          <li key={e.id} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm ${e.ok ? "bg-ground font-semibold text-ink" : "border border-dashed border-rule text-ink-soft"}`}>
            <Icon name={e.ok ? "check" : "x"} className={`size-4 ${e.ok ? "text-sign" : ""}`} />
            <span>
              {e.label}
              {e.detail ? <span className={e.ok ? "font-normal text-ink-soft" : ""}> · {e.detail}</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
