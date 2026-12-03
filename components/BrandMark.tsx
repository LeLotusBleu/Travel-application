/** The app mark (same drawing as app/icon.svg): a paper plane on a dashed route over a sunset horizon. */
export function BrandMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 512 512" className={className}>
      <defs>
        <linearGradient id="bm-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b2a4a" />
          <stop offset=".55" stopColor="#0a5a9c" />
          <stop offset="1" stopColor="#ffb36b" />
        </linearGradient>
        <clipPath id="bm-tile">
          <rect width="512" height="512" rx="112" />
        </clipPath>
      </defs>
      <g clipPath="url(#bm-tile)">
        <rect width="512" height="512" fill="url(#bm-sky)" />
        <circle cx="352" cy="350" r="78" fill="#f5c400" />
        <path d="M0 400 Q120 322 238 378 T512 346 V512 H0Z" fill="#14456e" />
        <path d="M0 452 Q160 394 300 442 T512 418 V512 H0Z" fill="#0b2a4a" />
        <path d="M84 340 C140 212 290 150 372 150" stroke="#fff" strokeWidth="12" strokeLinecap="round" strokeDasharray="2 26" fill="none" />
        <g transform="translate(350 88) scale(2.1) rotate(8 30 30)">
          <path d="M4 22 60 4 40 58 28 36Z" fill="#fff" />
          <path d="M28 36 60 4 40 58Z" fill="#cfe0ee" />
        </g>
      </g>
    </svg>
  );
}
