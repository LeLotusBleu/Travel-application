"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ProfileForm({ email, initialName }: { email: string | undefined; initialName: string }) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: name }),
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string; displayName?: string };
    setBusy(false);
    if (!res.ok) {
      setError(body.error ?? "Could not save your name.");
      return;
    }
    setName(body.displayName ?? name);
    setSaved(true);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="max-w-md space-y-4 rounded-xl border border-rule bg-panel p-5">
      <div className="space-y-1">
        <p className="text-sm text-ink-soft">Signed in as</p>
        <p className="text-base font-medium">{email}</p>
      </div>
      <label className="block text-base font-medium">
        Your name
        <input
          required
          maxLength={60}
          autoComplete="name"
          className="mt-1 min-h-11 w-full rounded-lg border border-rule bg-white px-3 py-2 font-normal"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setSaved(false);
          }}
        />
      </label>
      <p className="text-sm text-ink-soft">This is the name travelling companions see on your trips.</p>
      {error && (
        <p role="alert" className="text-base font-medium text-alert">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="text-base font-medium text-ink">
          Saved.
        </p>
      )}
      <button disabled={busy} className="min-h-11 rounded-lg bg-ink px-4 font-medium text-white disabled:opacity-50">
        {busy ? "Saving…" : "Save"}
      </button>
    </form>
  );
}
