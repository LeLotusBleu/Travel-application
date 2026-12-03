"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function TripTabs({ tripId }: { tripId: string }) {
  const pathname = usePathname();
  const tabs = [
    { href: `/trips/${tripId}`, label: "Itinerary" },
    { href: `/trips/${tripId}/finances`, label: "Finances" },
    { href: `/trips/${tripId}/ai`, label: "Smart add" },
  ];
  return (
    <nav className="flex gap-1 border-b border-rule" aria-label="Trip sections">
      {tabs.map((t) => {
        const active = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`-mb-px flex min-h-11 items-center border-b-4 px-4 text-base ${active ? "border-sign font-semibold text-ink" : "border-transparent text-ink-soft hover:text-ink"}`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
