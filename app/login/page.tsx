"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    const supabase = createClient();
    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setError(error.message);
      else {
        router.push("/trips");
        router.refresh();
      }
    } else {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { display_name: name || email.split("@")[0] } },
      });
      if (error) {
        setError(/rate limit/i.test(error.message) ? "Too many sign-up emails have been sent. Please try again later." : error.message);
      } else if (data.user && data.user.identities?.length === 0) {
        // Supabase hides whether an address is registered by returning a user with no identities.
        setError("That email already has an account. Sign in instead.");
      } else if (data.session) {
        router.push("/trips");
        router.refresh();
      } else {
        setInfo("Account created. Check your email to confirm it, then sign in.");
        setMode("signin");
      }
    }
    setBusy(false);
  }

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold">{mode === "signin" ? "Sign in" : "Create an account"}</h1>
        {mode === "signup" && (
          <label className="block text-sm">
            Your name
            <input required maxLength={60} autoComplete="name" className="mt-1 w-full rounded border border-stone-300 px-3 py-2" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        <label className="block text-sm">
          Email
          <input type="email" required autoComplete="email" className="mt-1 w-full rounded border border-stone-300 px-3 py-2" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block text-sm">
          Password
          <input
            type="password"
            required
            minLength={8}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            className="mt-1 w-full rounded border border-stone-300 px-3 py-2"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {info && <p className="text-sm text-green-700">{info}</p>}
        <button disabled={busy} className="w-full rounded bg-stone-900 px-3 py-2 text-white disabled:opacity-50">
          {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Sign up"}
        </button>
        <button type="button" className="w-full text-sm text-stone-600 underline" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(null); }}>
          {mode === "signin" ? "No account? Sign up" : "Have an account? Sign in"}
        </button>
      </form>
    </main>
  );
}
