import { cache } from "react";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { createClient } from "./supabase/server";

/**
 * Who is signed in, read from the session token. The project signs tokens with an asymmetric key, so
 * getClaims() verifies the signature locally against a cached key instead of the ~200 ms round trip to
 * Supabase that getUser() makes on every request. The proxy already trusts the same claims.
 */
async function sessionUser(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  return claims?.sub ? { id: claims.sub, email: typeof claims.email === "string" ? claims.email : undefined } : null;
}

/** For pages: the signed-in user, or a redirect to /login. Memoised per request so a layout and its page share one auth round trip. */
export const requireUser = cache(async () => {
  const supabase = await createClient();
  const user = await sessionUser(supabase);
  if (!user) redirect("/login");
  return { supabase, user };
});

/** The signed-in user's own display name (RLS only lets them read their own row here), falling back to the email prefix. */
export async function getDisplayName(supabase: Awaited<ReturnType<typeof createClient>>, user: { id: string; email?: string }) {
  const { data } = await supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle();
  return data?.display_name?.trim() || user.email?.split("@")[0] || "You";
}

/** For route handlers: the signed-in user, or a 401 response to return. */
export async function apiUser() {
  const supabase = await createClient();
  const user = await sessionUser(supabase);
  if (!user) return { error: NextResponse.json({ error: "Not signed in" }, { status: 401 }) } as const;
  return { supabase, user } as const;
}

export const badRequest = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
