"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function TripTabs({ tripId }: { tripId: string }) {
  const pathname = usePathname();
  const tabs = [
    { href: `/trips/${tripId}`, label: "Itinerary" },
    { href: `/trips/${tripId}/finances`, label: "Finances" },
  ];
  return (
    <nav className="flex gap-1 border-b border-stone-200" aria-label="Trip sections">
      {tabs.map((t) => {
        const active = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`-mb-px border-b-2 px-4 py-2 text-sm ${active ? "border-stone-900 font-medium" : "border-transparent text-stone-600 hover:text-stone-900"}`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
