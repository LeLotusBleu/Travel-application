/**
 * Banner for the Smart add tab: a dusk sky, sun, layered hills and a paper plane on a dashed route
 * from a pin, with a ticket and a play button drifting by for the two things you can drop in.
 * Pure SVG geometry; the text sits on the dark end of the sky for contrast.
 */
export function SmartAddHero() {
  return (
    <section className="relative isolate overflow-hidden rounded-xl bg-[#0b2a4a] text-white" aria-labelledby="smart-add-h">
      <svg aria-hidden="true" viewBox="0 0 800 200" preserveAspectRatio="xMaxYMax slice" className="absolute inset-0 -z-10 size-full">
        <defs>
          <linearGradient id="hero-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0b2a4a" />
            <stop offset=".6" stopColor="#0a5a9c" />
            <stop offset="1" stopColor="#ffb36b" />
          </linearGradient>
          <linearGradient id="hero-fade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#0b2a4a" stopOpacity=".95" />
            <stop offset=".5" stopColor="#0b2a4a" stopOpacity=".5" />
            <stop offset=".72" stopColor="#0b2a4a" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width="800" height="200" fill="url(#hero-sky)" />
        {/* soften the sky on the left so the headline stays readable; the scene is drawn on top */}
        <rect width="800" height="200" fill="url(#hero-fade)" />
        <circle cx="640" cy="158" r="46" fill="#f5c400" />
        <path d="M300 170 Q400 116 500 152 T700 140 T800 150 V200 H300Z" fill="#14456e" />
        <path d="M220 194 Q350 152 480 186 T800 170 V200 H220Z" fill="#0b2a4a" />
        {/* route from the pin to the plane */}
        <path d="M456 128 C500 62 600 40 690 74" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="1 11" fill="none" />
        <g transform="translate(686 66) scale(.6) rotate(14 30 30)">
          <path d="M4 22 60 4 40 58 28 36Z" fill="#fff" />
          <path d="M28 36 60 4 40 58Z" fill="#cfe0ee" />
        </g>
        {/* pin */}
        <g transform="translate(442 128) scale(.9)">
          <path d="M14 50C14 50 0 36 0 22a14 14 0 0 1 28 0c0 14-14 28-14 28Z" fill="#f5c400" />
          <circle cx="14" cy="22" r="5.5" fill="#0b2a4a" />
        </g>
        {/* ticket */}
        <g transform="translate(528 104) rotate(-6)">
          <path d="M0 4a4 4 0 0 1 4-4h54a4 4 0 0 1 4 4v9a7 7 0 0 0 0 13v9a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4v-9a7 7 0 0 0 0-13Z" fill="#fff" />
          <path d="M11 11h30M11 20h20" stroke="#0f1b2a" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M48 7v26" stroke="#c9d3dc" strokeWidth="2" strokeDasharray="2 4" />
        </g>
        {/* play */}
        <g transform="translate(716 92) rotate(5)">
          <rect width="56" height="38" rx="9" fill="#fff" />
          <path d="M22 10v18l15-9-15-9Z" fill="#0f1b2a" />
        </g>
      </svg>
      <div className="max-w-xl px-5 py-7 sm:px-8 sm:py-10">
        <h2 id="smart-add-h" className="text-2xl font-semibold tracking-tight text-balance sm:text-4xl">Drop it in. We&apos;ll find its day.</h2>
        <p className="mt-3 max-w-prose text-base text-pretty text-white/85 sm:text-lg">
          Scan a booking confirmation, or paste a TikTok or YouTube Short. Bookings land on the right day with their reference numbers; places come back with how to reach them from where you stay.
        </p>
      </div>
    </section>
  );
}
