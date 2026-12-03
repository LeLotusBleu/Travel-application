import { cache } from "react";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { createClient } from "./supabase/server";

/** For pages: the signed-in user, or a redirect to /login. Memoised per request so a layout and its page share one auth round trip. */
export const requireUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
});

/** For route handlers: the signed-in user, or a 401 response to return. */
export async function apiUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "Not signed in" }, { status: 401 }) } as const;
  return { supabase, user } as const;
}

export const badRequest = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
