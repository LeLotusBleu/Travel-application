import { AppHeader } from "@/components/AppHeader";
import { ProfileForm } from "@/components/ProfileForm";
import { getDisplayName, requireUser } from "@/lib/auth";

export default async function ProfilePage() {
  const { supabase, user } = await requireUser();
  const name = await getDisplayName(supabase, user);
  return (
    <>
      <AppHeader email={user.email} name={name} />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">Your profile</h1>
        <ProfileForm email={user.email} initialName={name} />
      </main>
    </>
  );
}
