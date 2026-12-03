import Link from "next/link";

export function AppHeader({ email, name }: { email: string | undefined; name?: string }) {
  return (
    <header className="sticky top-0 z-40 bg-ink text-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2">
        <Link href="/trips" className="flex min-h-11 items-center gap-2 text-lg font-semibold tracking-tight">
          <span aria-hidden="true" className="inline-flex size-8 items-center justify-center rounded-lg bg-signal text-ink">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <rect x="5" y="3" width="14" height="14" rx="3" />
              <path d="M5 11h14" />
              <circle cx="9" cy="14" r=".6" fill="currentColor" />
              <circle cx="15" cy="14" r=".6" fill="currentColor" />
              <path d="m8 21 2-4M16 21l-2-4" />
            </svg>
          </span>
          JapanGoGo
        </Link>
        <form action="/auth/signout" method="post" className="flex items-center gap-3 text-sm text-white/80">
          <Link href="/profile" className="flex min-h-11 items-center underline-offset-2 hover:underline" title={email}>
            {name ?? email}
          </Link>
          <button className="min-h-11 rounded-lg border border-white/30 px-3 font-medium hover:bg-white/10">Sign out</button>
        </form>
      </div>
    </header>
  );
}
