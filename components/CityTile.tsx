import type { ReactNode } from "react";

export type CityKey = "tokyo" | "osaka" | "fukuoka" | "nagoya" | "sapporo" | "okinawa" | "sendai";

type Art = { label: string; kanji: string; colour: string; viewBox: string; glyph: string; node: ReactNode };

const CUT = "#ffffff";
const cut = { stroke: CUT, strokeWidth: 1.4, fill: "none", strokeLinecap: "round" as const };

export const CITIES: Record<CityKey, Art> = {
  // Tokyo Tower: spire, top deck, tapering upper frame, main deck and four splayed legs.
  tokyo: {
    label: "Tokyo Tower",
    kanji: "東京",
    colour: "#dc2626",
    viewBox: "0 0 64 64",
    glyph: "h-11 w-11",
    node: (
      <>
        <rect x="31.2" y="2" width="1.6" height="14" fill="currentColor" />
        <rect x="27" y="16" width="10" height="3.5" rx="0.8" fill="currentColor" />
        <path d="M28.6 19.5h6.8L38 34H26z" fill="currentColor" />
        <rect x="23" y="34" width="18" height="3.4" rx="0.8" fill="currentColor" />
        <path d="M26 37.4h12L49 59h-7L32 45 22 59h-7z" fill="currentColor" />
        <path {...cut} d="M29 21.5 35 32M35 21.5 29 32M28.6 25.5h6.8M27.6 29.5h8.8" />
        <path {...cut} d="M28.5 40 36 50M35.5 40 28 50" />
      </>
    ),
  },
  // Osaka Castle: stone base, five tiers of white wall under green roofs, gold-trimmed top floor.
  osaka: {
    label: "Osaka Castle",
    kanji: "大阪",
    colour: "#ea580c",
    viewBox: "0 0 64 64",
    glyph: "h-11 w-11",
    node: (
      <>
        <path d="M5 59h54l-3-8H8z" fill="currentColor" />
        <rect x="12" y="43" width="40" height="8" fill="currentColor" />
        <path d="M4 43c5-.5 8-2 10-5h36c2 3 5 4.500 10 5z" fill="currentColor" />
        <rect x="17" y="35" width="30" height="3" fill="currentColor" />
        <path d="M11 35c4-.5 7-2 9-5h24c2 3 5 4.500 9 5z" fill="currentColor" />
        <rect x="21" y="28" width="22" height="2" fill="currentColor" />
        <path d="M16 28c4-.5 6-2 8-5h16c2 3 4 4.500 8 5z" fill="currentColor" />
        <rect x="25" y="19" width="14" height="4" fill="currentColor" />
        <path d="M20 19c4-.5 6-2 8-5h8c2 3 4 4.500 8 5z" fill="currentColor" />
        <path d="M22 14c-3 0-4-3-3-5 1 1.500 2.500 2 4 2M42 14c3 0 4-3 3-5-1 1.500-2.500 2-4 2" fill="currentColor" />
        <path d="M30 14 32 5l2 9z" fill="currentColor" />
        <path {...cut} d="M17 47h30M20 39.500h24M24 32h16" strokeDasharray="1.500 3" />
        <path {...cut} d="M8 53.500h48" />
      </>
    ),
  },
  // Nanzoin Buddha (Sasaguri): the 41 m bronze Shaka Nehan-zo, lying on his right side, head propped on his hand.
  fukuoka: {
    label: "Nanzoin reclining Buddha",
    kanji: "福岡",
    colour: "#0f766e",
    viewBox: "0 12 64 40",
    glyph: "h-9 w-14",
    node: (
      <>
        <path d="M0 52c8-1 12-6 20-6h24c8 0 12 5 20 6z" fill="currentColor" opacity=".16" />
        <circle cx="11.500" cy="31.500" r="7.500" fill="currentColor" />
        <path d="M8 26.500c0-4 2.500-6.500 4-8.500 1.500 2 4 4.500 4 8.500z" fill="currentColor" />
        <path d="M6 38.500 8 46h13l-1-8z" fill="currentColor" />
        <path d="M18 34c8-5 22-5 32-3 5 1 9 3 10 7 .6 2.500-.6 4.500-3 5H22c-3 0-4-2-4-5z" fill="currentColor" />
        <path d="M58 38.500c2-1 4-.5 5.500 1" stroke="currentColor" strokeWidth="2.500" fill="none" strokeLinecap="round" />
        <path {...cut} d="M11.500 28c1 1 2.500 1 3.500 0M24 38c4-2 8-2 11 0M38 35c4-2 8-2 11 0M9 41.500h8" />
        <path d="M2 52h60" stroke="currentColor" strokeWidth="2.500" strokeLinecap="round" />
      </>
    ),
  },
  // Nagoya Castle: heavy sloped stone base, compact keep, big golden shachihoko on the roof ridge.
  nagoya: {
    label: "Nagoya Castle",
    kanji: "名古屋",
    colour: "#ca8a04",
    viewBox: "0 0 64 64",
    glyph: "h-11 w-11",
    node: (
      <>
        <path d="M2 59c6-1 10-6 12-14h36c2 8 6 13 12 14z" fill="currentColor" />
        <rect x="16" y="35" width="32" height="10" fill="currentColor" />
        <path d="M9 35c5-.5 9-2 11-6h24c2 4 6 5.500 11 6z" fill="currentColor" />
        <rect x="21" y="23" width="22" height="6" fill="currentColor" />
        <path d="M15 23c5-.5 8-2 10-6h14c2 4 5 5.500 10 6z" fill="currentColor" />
        <path d="M24 17c3-3 5-6 8-6s5 3 8 6z" fill="currentColor" />
        <path d="M23 12c-3-1-5-4-4-8 .5 2 2 3 4 3.500 0 2 1 3.500 3 4.500zM41 12c3-1 5-4 4-8-.5 2-2 3-4 3.500 0 2-1 3.500-3 4.500z" fill="currentColor" />
        <path {...cut} d="M20 41h24M24 26h16M18 52h28" strokeDasharray="1.500 3" />
      </>
    ),
  },
  // Sapporo Clock Tower: white wooden hall under a hipped roof, a small clock tower and belfry on the front.
  sapporo: {
    label: "Sapporo Clock Tower",
    kanji: "札幌",
    colour: "#2563eb",
    viewBox: "0 0 64 64",
    glyph: "h-11 w-11",
    node: (
      <>
        <rect x="31.200" y="1" width="1.600" height="7" fill="currentColor" />
        <path d="M26.500 16 32 8l5.500 8z" fill="currentColor" />
        <rect x="27" y="16" width="10" height="15" fill="currentColor" />
        <path d="M4 40 11 31h42l7 9z" fill="currentColor" />
        <rect x="8" y="40" width="48" height="19" fill="currentColor" />
        <circle cx="32" cy="23" r="3.600" fill={CUT} />
        <path {...cut} d="M32 20.800V23l1.600 1" />
        <path {...cut} d="M12 44v5M20 44v5M28 44v5M36 44v5M44 44v5M52 44v5M12 53v3M20 53v3M44 53v3M52 53v3" strokeWidth="2.200" />
        <rect x="29" y="50" width="6" height="9" fill={CUT} />
      </>
    ),
  },
  // Shureimon, Shuri Castle: two-tier hipped gate with swept red-tile eaves over lacquered pillars.
  okinawa: {
    label: "Shureimon Gate, Shuri Castle",
    kanji: "沖縄",
    colour: "#0891b2",
    viewBox: "0 0 64 64",
    glyph: "h-11 w-11",
    node: (
      <>
        <path d="M28 14c1.500-3 3-5 4-5s2.500 2 4 5z" fill="currentColor" />
        <path d="M15 22c5-.5 9-3 11-8h12c2 5 6 7.500 11 8l-3 3H18z" fill="currentColor" />
        <rect x="20" y="25" width="24" height="7" fill="currentColor" />
        <path d="M3 37c7-.5 12-3 15-7h28c3 4 8 6.500 15 7l-4 3.500H7z" fill="currentColor" />
        <rect x="9" y="40.500" width="4.500" height="15" fill="currentColor" />
        <rect x="21" y="40.500" width="4.500" height="15" fill="currentColor" />
        <rect x="38.500" y="40.500" width="4.500" height="15" fill="currentColor" />
        <rect x="50.500" y="40.500" width="4.500" height="15" fill="currentColor" />
        <rect x="25.500" y="40.500" width="13" height="2.600" fill="currentColor" />
        <path d="M4 55.500h56v3.500H4z" fill="currentColor" />
        <path {...cut} d="M25 28.500h14" strokeDasharray="1.800 1.800" />
        <path {...cut} d="M8 33.500c6-.5 10-2.500 13-5.500M56 33.500c-6-.5-10-2.500-13-5.500" />
      </>
    ),
  },
  // Sendai Daikannon: the 100 m slender white Kannon, flask in hand, standing on a broad base.
  sendai: {
    label: "Sendai Daikannon",
    kanji: "仙台",
    colour: "#7c3aed",
    viewBox: "0 0 64 64",
    glyph: "h-11 w-11",
    node: (
      <>
        <path d="M32 1.500c1.500 1.800 2.500 3 2.500 4.500h-5c0-1.500 1-2.700 2.500-4.500z" fill="currentColor" />
        <path d="M26.500 11c0-3 2-5.500 5.500-5.500s5.500 2.500 5.500 5.500c0 2.500-1 4-2 5h-7c-1-1-2-2.500-2-5z" fill="currentColor" />
        <path d="M29 16h6l1.200 5c1.800 9 2.800 20 3.800 31H24c1-11 2-22 3.800-31z" fill="currentColor" />
        <path d="M36 24c3.500 1 5.500 4 5.500 8-.5 2.500-2 3.500-4 3" stroke="currentColor" strokeWidth="2.200" fill="none" strokeLinecap="round" />
        <path d="M37.500 35h4.500l-.7 4.500h-3.100z" fill="currentColor" />
        <path d="M18 59v-7h28v7z" fill="currentColor" />
        <path d="M22 52v-2.500h20V52z" fill="currentColor" />
        <path {...cut} d="M29.500 24c.5 8 0 17-3 26M34 24c.8 9 2 18 4 26M32 11.500v1.500" />
      </>
    ),
  },
};

export const CITY_KEYS = Object.keys(CITIES) as CityKey[];

/** Which city a trip is about, from its name. Null when there is no landmark for it. */
export function cityFromName(name: string): CityKey | null {
  const n = name.toLowerCase();
  const table: [CityKey, string[]][] = [
    ["tokyo", ["tokyo"]],
    ["osaka", ["osaka"]],
    ["fukuoka", ["fukuoka", "hakata"]],
    ["nagoya", ["nagoya"]],
    ["sapporo", ["sapporo", "hokkaido"]],
    ["okinawa", ["okinawa", "naha"]],
    ["sendai", ["sendai"]],
  ];
  return table.find(([, words]) => words.some((w) => n.includes(w)))?.[0] ?? null;
}

/** Station-sign tile: Japanese city name, the landmark, and a bar in the city's colour. */
export function CityTile({ city, className = "size-20" }: { city: CityKey; className?: string }) {
  const a = CITIES[city];
  return (
    <span className={`flex shrink-0 flex-col items-center overflow-hidden rounded-xl border-2 border-ink bg-white text-ink ${className}`}>
      <span className="pt-1 text-sm leading-none font-bold">{a.kanji}</span>
      <span className="flex flex-1 items-center justify-center">
        <svg role="img" aria-label={a.label} viewBox={a.viewBox} className={a.glyph}>
          {a.node}
        </svg>
      </span>
      <span className="h-1.5 w-full" style={{ background: a.colour }} />
    </span>
  );
}
