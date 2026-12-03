import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CityTile } from "@/components/CityTile";
import { DemoFilm } from "@/components/DemoFilm";
import { TripDates } from "@/components/TripDates";

export const metadata: Metadata = {
  title: "JapanGoGo: plan, route and split your Japan trip",
  description: "Build a day-by-day Japan itinerary from a file or a screenshot, route it on real timetables, track and split the costs, and let AI read your tickets and short videos.",
};

const TRY = "/login";

function TryButton({ className = "" }: { className?: string }) {
  return (
    <Link href={TRY} className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-6 text-lg font-semibold ${className}`}>
      Try it now
      <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 10h11M11 5l5 5-5 5" />
      </svg>
    </Link>
  );
}

function Logo() {
  return (
    <span aria-hidden="true" className="inline-flex size-8 items-center justify-center rounded-lg bg-signal text-ink">
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <rect x="5" y="3" width="14" height="14" rx="3" />
        <path d="M5 11h14" />
        <circle cx="9" cy="14" r=".6" fill="currentColor" />
        <circle cx="15" cy="14" r=".6" fill="currentColor" />
        <path d="m8 21 2-4M16 21l-2-4" />
      </svg>
    </span>
  );
}

/** Stop marker from the itinerary: a numbered roundel, yellow when it is the next stop. */
function Roundel({ n, next }: { n: number; next?: boolean }) {
  return (
    <span aria-hidden="true" className={`inline-flex size-9 shrink-0 items-center justify-center rounded-full border-[3px] text-base font-bold ${next ? "border-signal bg-signal text-ink" : "border-white bg-transparent text-white"}`}>
      {n}
    </span>
  );
}

/** The leg between two stops: a rail in the mode's colour (dotted when walking). */
function Leg({ colour, dotted, label }: { colour: string; dotted?: boolean; label: string }) {
  return (
    <div className="flex items-center gap-3 py-1.5 pl-[16px]">
      <span aria-hidden="true" className="block h-9 w-1.5 shrink-0 rounded-full" style={dotted ? { backgroundImage: `radial-gradient(${colour} 45%, transparent 50%)`, backgroundSize: "6px 8px", backgroundColor: "transparent" } : { background: colour }} />
      <span className="text-base text-white/85">{label}</span>
    </div>
  );
}

function DepartureBoard() {
  return (
    <figure className="rounded-2xl bg-ink p-4 text-white shadow-xl shadow-ink/20 sm:p-6">
      <figcaption className="flex items-baseline justify-between gap-3 border-b border-white/20 pb-3">
        <span className="text-lg font-semibold">Day 4 · Fri 5 Feb</span>
        <span className="text-sm text-white/75">Sample trip: Tokyo</span>
      </figcaption>
      <div className="mt-3">
        <div className="flex items-center gap-3">
          <Roundel n={1} />
          <div>
            <p className="text-lg font-semibold leading-snug">APA Hotel Shinjuku Kabukicho</p>
            <p lang="ja" className="text-base text-white/75">
              新宿歌舞伎町
            </p>
          </div>
          <span className="ml-auto text-lg font-semibold">08:20</span>
        </div>
        <Leg colour="#2563eb" label="JR Chūō, Keiyō lines · 52 min" />
        <div className="flex items-center gap-3 rounded-xl bg-white/10 p-2 -m-2">
          <Roundel n={2} next />
          <div>
            <p className="text-lg font-semibold leading-snug">Tokyo Disneyland</p>
            <p lang="ja" className="text-base text-white/75">
              東京ディズニーランド
            </p>
          </div>
          <span className="ml-auto rounded bg-signal px-2 py-0.5 text-sm font-bold text-ink">NEXT</span>
        </div>
        <Leg colour="#78716c" dotted label="Walk · 6 min" />
        <div className="flex items-center gap-3">
          <Roundel n={3} />
          <div>
            <p className="text-lg font-semibold leading-snug">Ikspiari dinner</p>
            <p className="text-base text-white/75">Maihama</p>
          </div>
          <span className="ml-auto text-lg font-semibold">19:00</span>
        </div>
      </div>
    </figure>
  );
}

/* Feature visuals: synthetic sample data, labelled as such. */

function Chip({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "me" }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-medium ${tone === "me" ? "bg-ink text-white" : "bg-ground text-ink"}`}>{children}</span>;
}

function UploadVisual() {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <span className="inline-flex items-center gap-2 rounded-lg border border-dashed border-rule bg-panel px-3 py-2 text-base font-medium">
          <span aria-hidden="true" className="rounded bg-ground px-1.5 text-sm font-bold">JSON</span>
          tokyo-feb-2027.json
        </span>
        <span className="inline-flex items-center gap-2 rounded-lg border border-dashed border-rule bg-panel px-3 py-2 text-base font-medium">
          <span aria-hidden="true" className="rounded bg-ground px-1.5 text-sm font-bold">IMG</span>
          plan-screenshot.png
        </span>
      </div>
      <svg aria-hidden="true" viewBox="0 0 20 20" className="mx-6 size-6 text-ink-soft" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 3v13M5 11l5 5 5-5" />
      </svg>
      <div className="flex items-center gap-4 rounded-2xl border border-rule bg-panel p-3 shadow-sm">
        <CityTile city="tokyo" />
        <div className="min-w-0 space-y-1.5">
          <p className="text-lg font-semibold leading-snug">Tokyo, February 2027</p>
          <TripDates start="2027-02-02" end="2027-02-07" />
          <div className="flex flex-wrap gap-1.5">
            <Chip tone="me">Jack (you)</Chip>
            <Chip>Traveler 2</Chip>
            <Chip>Traveler 3</Chip>
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ title, sub, right, note }: { title: string; sub: string; right: string; note: string }) {
  return (
    <li className="flex items-start justify-between gap-4 py-3">
      <div>
        <p className="text-base font-semibold">{title}</p>
        <p className="text-base text-ink-soft">{sub}</p>
      </div>
      <div className="text-right">
        <p className="text-base font-semibold">{right}</p>
        <p className="text-sm text-ink-soft">{note}</p>
      </div>
    </li>
  );
}

function MoneyVisual() {
  return (
    <div className="overflow-hidden rounded-2xl border border-rule bg-panel shadow-sm">
      <div className="flex gap-1.5 overflow-x-auto border-b border-rule bg-ground p-2" aria-hidden="true">
        {["Before trip", "Day 1", "Day 2", "Day 3", "Day 4"].map((d, i) => (
          <span key={d} className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-semibold ${i === 4 ? "bg-ink text-white" : "text-ink-soft"}`}>
            {d}
          </span>
        ))}
      </div>
      <ul className="divide-y divide-rule px-4">
        <Row title="Tokyo Disneyland" sub="Paid by Jack · Just me" right="¥8,900" note="1-Day Passport" />
        <Row title="Ikspiari dinner" sub="Paid by Jack · Split equally" right="¥1,500 each" note="¥4,500 for 3" />
        <Row title="Souvenirs" sub="Paid by Traveler 2 · Split by shares" right="¥3,600" note="Shares 1 : 2" />
      </ul>
      <p className="border-t border-rule bg-ground px-4 py-2 text-sm text-ink-soft">Sample data</p>
    </div>
  );
}

function ScanVisual() {
  return (
    <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
      <div aria-hidden="true" className="w-36 shrink-0 -rotate-2 rounded-md border border-rule bg-white p-2 text-[9px] leading-tight text-ink-soft shadow-sm">
        <p className="font-semibold text-ink">Park Ticket</p>
        <p className="mt-1">1-Day Passport</p>
        <p className="mt-1 border-t border-rule pt-1">Admission Date</p>
        <p className="font-semibold text-ink">Feb 5, 2027</p>
        <p className="mt-1">Tokyo Disneyland</p>
        <p className="mt-2 text-red-600/70">TEST – NOT A VALID TICKET</p>
      </div>
      <svg aria-hidden="true" viewBox="0 0 20 20" className="size-6 shrink-0 rotate-90 text-ink-soft sm:rotate-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 10h11M11 5l5 5-5 5" />
      </svg>
      <div className="w-full overflow-hidden rounded-xl border-2 border-sign bg-panel">
        <div className="flex items-center justify-between bg-ink px-4 py-2.5 text-white">
          <span className="text-base font-semibold">Activity</span>
          <span aria-hidden="true" className="inline-flex size-7 items-center justify-center rounded-full border-2 border-white bg-sign">
            <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="m5 10.500 3.500 3.500L15 6.500" />
            </svg>
          </span>
        </div>
        <div className="space-y-1 p-4">
          <p className="text-lg font-semibold leading-snug">1-Day Passport</p>
          <p className="text-base text-ink-soft">Tokyo Disneyland</p>
          <p className="pt-1 text-base font-semibold text-sign">Goes on Day 4 · Fri 5 Feb · Tokyo</p>
        </div>
      </div>
    </div>
  );
}

function VideoVisual() {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 rounded-xl bg-ink p-3 text-white">
        <span aria-hidden="true" className="inline-flex size-12 shrink-0 items-center justify-center rounded-lg bg-white/15">
          <svg viewBox="0 0 24 24" className="size-6" fill="currentColor">
            <path d="M8 5.500v13l11-6.500z" />
          </svg>
        </span>
        <div className="min-w-0">
          <p className="truncate text-base font-semibold">Hidden Kyoto lunch spots</p>
          <p className="text-sm text-white/75">youtube.com/shorts · 0:42</p>
        </div>
      </div>
      <article className="space-y-2 rounded-xl border border-rule bg-panel p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-lg font-semibold leading-snug">Okutan Arashiyama Soba</p>
            <p lang="ja" className="text-base text-ink-soft">
              嵐山 おくたん
            </p>
          </div>
          <Chip>Restaurant</Chip>
        </div>
        <p className="text-base text-ink-soft">Soba and tofu by the Togetsukyo bridge.</p>
        <p className="text-base font-semibold">¥1,800 per person (SGD: 17)</p>
        <p className="text-base text-ink-soft">Best: before 11:30 · From your hotel: train, 35 min</p>
        <span className="inline-flex min-h-11 items-center rounded-lg bg-ink px-4 text-base font-semibold text-white">Add to Day 2</span>
      </article>
    </div>
  );
}

function Feature({ id, line, name, title, children, visual, flip }: { id: string; line: string; name: string; title: string; children: ReactNode; visual: ReactNode; flip?: boolean }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="border-t border-rule py-12 sm:py-16">
      <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 md:grid-cols-2 md:gap-14">
        <div className={flip ? "md:order-2" : ""}>
          <p className="flex items-center gap-3 text-base font-semibold">
            <span aria-hidden="true" className="inline-block h-1.5 w-12 rounded-full" style={{ background: line }} />
            {name}
          </p>
          <h2 id={`${id}-h`} className="mt-3 text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
            {title}
          </h2>
          <div className="mt-4 max-w-prose space-y-3 text-lg text-ink-soft">{children}</div>
        </div>
        <div className={flip ? "md:order-1" : ""}>{visual}</div>
      </div>
    </section>
  );
}

export default function Landing() {
  return (
    <main className="flex-1">
      <header className="bg-ink text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-2">
          <span className="flex min-h-11 items-center gap-2 text-lg font-semibold tracking-tight">
            <Logo />
            JapanGoGo
          </span>
          <Link href={TRY} className="inline-flex min-h-11 items-center rounded-lg border border-white/40 px-4 text-base font-semibold hover:bg-white/10">
            Try it now
          </Link>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 md:grid-cols-[1.05fr_1fr] md:gap-14 md:py-20">
        <div>
          <h1 className="text-4xl leading-[1.08] font-semibold tracking-tight text-balance sm:text-5xl md:text-6xl">Your Japan trip, from first plan to last yen.</h1>
          <p className="mt-5 max-w-prose text-lg text-ink-soft sm:text-xl">
            Bring an itinerary, a ticket or a short video. JapanGoGo lays out every day, routes it on real train timetables, and keeps the costs split fairly between travellers.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <TryButton className="bg-ink text-white hover:bg-sign-deep" />
            <a href="#demo" className="inline-flex min-h-12 items-center px-2 text-lg font-semibold text-sign underline underline-offset-4">
              See what it does
            </a>
          </div>
        </div>
        <DepartureBoard />
      </div>

      <section id="demo" aria-labelledby="demo-h" className="border-t border-rule py-12 sm:py-16">
        <div className="mx-auto max-w-5xl px-4">
          <h2 id="demo-h" className="text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
            See what it does.
          </h2>
          <p className="mt-3 max-w-prose text-lg text-ink-soft">Under three minutes: a picture becomes a trip, a ticket lands on the right day, and a short video turns into places to go. Sample data throughout.</p>
          <div className="mt-8">
            <DemoFilm />
          </div>
        </div>
      </section>

      <Feature id="itinerary" line="#2563eb" name="Itinerary" title="Bring the plan you already have." visual={<UploadVisual />}>
        <p>Upload a JSON itinerary, or a screenshot or photo of one. JapanGoGo builds the trip day by day and pins every hotel, sight and restaurant on the map.</p>
        <p>Each trip gets its own station-sign tile, and every traveller has a place in it from the start.</p>
      </Feature>

      <Feature id="money" line="#16a34a" name="Budget and splitting" title="Know what it costs, and who paid for what." visual={<MoneyVisual />} flip>
        <p>Log each cost against the stop it was for, and browse spending one day at a time. Planned costs stay as a budget until you pay them.</p>
        <p>Split any bill just for you, equally, or by shares. Everyone sees the same day-by-day record.</p>
      </Feature>

      <Feature id="scan" line="#dc2626" name="AI ticket scan" title="Photograph a ticket. It lands on the right day." visual={<ScanVisual />}>
        <p>Snap or paste a flight, hotel, train or attraction booking. The AI reads each one, says what it is, and matches it to the day it falls on.</p>
        <p>Tick the ones you want and add them to the itinerary in one tap.</p>
      </Feature>

      <Feature id="video" line="#0f1b2a" name="Short-video recommendations" title="Saw a place on a video? Plan it in a minute." visual={<VideoVisual />} flip>
        <p>Paste a YouTube Short or TikTok link. JapanGoGo works out which places the video shows, with a price, the best time to go, and directions from where you are staying that day.</p>
        <p>It reads the title, caption and frames, and the spoken words when YouTube shares them.</p>
      </Feature>

      <section className="border-t border-rule py-10">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-xl font-semibold">Also on board</h2>
          <ul className="mt-3 grid gap-x-8 gap-y-2 text-lg text-ink-soft sm:grid-cols-3">
            <li>Real timetable routes with fares and transfers, coloured by mode</li>
            <li>Nearby places to eat, from where you are or the first stop of the day</li>
            <li>Names in Japanese beside English, for taxi drivers and map searches</li>
          </ul>
        </div>
      </section>

      <section className="bg-ink text-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-14 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="max-w-xl text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">Next stop: your trip.</h2>
          <TryButton className="bg-signal text-ink hover:bg-white" />
        </div>
      </section>

      <footer className="bg-ink text-sm text-white/70">
        <div className="mx-auto max-w-6xl border-t border-white/15 px-4 py-5">JapanGoGo. Screens above use sample data.</div>
      </footer>
    </main>
  );
}
