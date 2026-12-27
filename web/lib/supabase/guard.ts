import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { supabaseEnv } from "./env";

/** Keeps a signed-in person's session fresh and sends everyone else to sign in. The database still checks every read. */
export async function guard(request: NextRequest) {
  const { url, key } = supabaseEnv();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  if (data?.claims) return response;

  const away = NextResponse.redirect(new URL("/sign-in", request.url));
  for (const cookie of response.cookies.getAll()) away.cookies.set(cookie);
  return away;
}
