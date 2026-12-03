import { AppHeader } from "@/components/AppHeader";
import { getDisplayName, requireUser } from "@/lib/auth";

export default async function TripsLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user } = await requireUser();
  const name = await getDisplayName(supabase, user);
  return (
    <>
      <AppHeader email={user.email} name={name} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}
