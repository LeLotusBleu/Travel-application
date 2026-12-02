import { AppHeader } from "@/components/AppHeader";
import { requireUser } from "@/lib/auth";

export default async function TripsLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireUser();
  return (
    <>
      <AppHeader email={user.email} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}
