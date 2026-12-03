import Link from "next/link";
import { BrandMark } from "./BrandMark";

export function AppHeader({ email }: { email: string | undefined }) {
  return (
    <header className="sticky top-0 z-40 bg-ink text-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2">
        <Link href="/trips" className="flex min-h-11 items-center gap-2 text-lg font-semibold tracking-tight">
          <BrandMark className="size-8 shrink-0" />
          Trip Planner
        </Link>
        <form action="/auth/signout" method="post" className="flex items-center gap-3 text-sm text-white/80">
          <span className="hidden sm:inline">{email}</span>
          <button className="min-h-11 rounded-lg border border-white/30 px-3 font-medium hover:bg-white/10">Sign out</button>
        </form>
      </div>
    </header>
  );
}
