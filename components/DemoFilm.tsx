"use client";

import { useState } from "react";

/**
 * The product film. Shows a poster first so the page stays light; the film (a self-contained page in
 * /public/demo) is loaded only when asked for, and starts playing straight away.
 */
export function DemoFilm() {
  const [playing, setPlaying] = useState(false);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-ink shadow-xl shadow-ink/20">
      {playing ? (
        <iframe src="/demo/index.html?autoplay=1" title="JapanGoGo demo film" allow="autoplay; fullscreen" allowFullScreen className="absolute inset-0 size-full border-0" />
      ) : (
        <button type="button" onClick={() => setPlaying(true)} className="group absolute inset-0 flex size-full flex-col items-center justify-center gap-5 bg-gradient-to-b from-[#0b2a4a] via-[#0a5a9c] to-[#ffb36b] p-6 text-center text-white">
          <span className="text-balance text-3xl leading-tight font-semibold tracking-tight sm:text-5xl">Plan trips from anything.</span>
          <span className="inline-flex min-h-14 items-center gap-3 rounded-full bg-white px-7 text-lg font-semibold text-ink group-hover:bg-signal group-focus-visible:outline-3 group-focus-visible:outline-offset-4 group-focus-visible:outline-white">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
            Watch the film, 2 min 40 s
          </span>
          <span className="text-base text-white/85">With voice-over and captions</span>
        </button>
      )}
    </div>
  );
}
