"use client";

import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";

/**
 * A native modal <dialog> styled as a bottom sheet (a centred card from the lg breakpoint).
 * The browser supplies the top layer, inert page, focus containment, Esc / back-gesture
 * dismissal and focus return; closedby="any" adds click-outside dismissal.
 * Mount it only while it should be open: it calls showModal() on mount.
 */
export function ModalSheet({ label, onClose, className = "", children }: { label: string; onClose: () => void; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  // Safari has no closedby yet: close when the click lands on the backdrop (outside the panel's box).
  function onClick(e: MouseEvent<HTMLDialogElement>) {
    const d = e.currentTarget;
    if ("closedBy" in d || e.target !== d) return;
    const r = d.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) onClose();
  }

  return (
    <dialog
      ref={ref}
      aria-label={label}
      {...({ closedby: "any" } as object)}
      onClose={onClose}
      onClick={onClick}
      className={`sheet-in m-0 mt-auto w-full max-w-none bg-panel text-ink backdrop:bg-ink/50 lg:m-auto ${className}`}
    >
      {children}
    </dialog>
  );
}
