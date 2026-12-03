const PATHS = {
  plane: "M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2Z",
  bed: "M3 18V6M3 13h18v5M21 13v-2a3 3 0 0 0-3-3h-7v5M7 11h.01",
  train: "M7 3h10a2 2 0 0 1 2 2v9a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V5a2 2 0 0 1 2-2ZM5 11h14M9 14h.01M15 14h.01M8 21l2-4M16 21l-2-4",
  bus: "M6 3h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM4 11h16M8 15h.01M16 15h.01M7 18v2M17 18v2",
  ship: "M3 17l1.5 3h15L21 17ZM5 17l-1-5h16l-1 5M12 12V4h5",
  car: "M5 17h14v-5l-2-5H7l-2 5ZM7 17v2M17 17v2M5 12h14M8 14.5h.01M16 14.5h.01",
  utensils: "M7 3v8M4 3v5a3 3 0 0 0 6 0V3M7 11v10M17 21V3c-2 1-3.5 3.5-3.5 7 0 2 1 3 3.5 3",
  landmark: "M3 21h18M5 21V11M9 21V11M15 21V11M19 21V11M3 11l9-6 9 6",
  ticket: "M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4ZM14 7v10",
  pin: "M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11ZM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2",
  coins: "M12 4c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3ZM4 7v5c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5",
  check: "m5 12.5 4.5 4.5L19 7.5",
  arrow: "M4 12h15M13 6l6 6-6 6",
  image: "M4 5h16v14H4ZM4 16l5-5 4 4 3-3 4 4M9 9h.01",
  star: "m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7Z",
  upload: "M12 16V4M7 9l5-5 5 5M4 16v4h16v-4",
  play: "M8 5v14l11-7Z",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1",
  x: "M6 6l12 12M18 6 6 18",
  walk: "M13 4.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM9 22l2-7-3-3 1-5 4 1 2 4 3 1M11 15l3 3v4",
  taxi: "M5 16h14v-4l-2-5H7l-2 5ZM8 4h8M6.5 16v3M17.5 16v3M8 13.5h.01M16 13.5h.01",
} as const;

export type IconName = keyof typeof PATHS;

/** One consistent outline set: 24 grid, 1.75 stroke, round caps. Decorative by default. */
export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}
