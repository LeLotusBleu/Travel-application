import Link from "next/link";

export function AppHeader({ email }: { email: string | undefined }) {
  return (
    <header className="sticky top-0 z-[1100] border-b border-stone-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
        <Link href="/trips" className="font-semibold">
          Trip Planner
        </Link>
        <form action="/auth/signout" method="post" className="flex items-center gap-3 text-sm text-stone-600">
          <span className="hidden sm:inline">{email}</span>
          <button className="rounded border border-stone-300 px-2 py-1 hover:bg-stone-100">Sign out</button>
        </form>
      </div>
    </header>
  );
}
