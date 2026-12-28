import { createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";
import { supabaseEnv } from "./env";
import { serverFetch } from "./fetch";

const LONGEST = 8_000;

/** Keeps a signed-in person's session fresh and sends everyone else to sign in. The database still checks every read. */
export async function guard(request: NextRequest) {
  const { url, key } = supabaseEnv();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    global: { fetch: serverFetch },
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
  const late = new Promise<null>((done) => setTimeout(done, LONGEST, null));
  const answer = await Promise.race([supabase.auth.getClaims(), late]);
  if (answer?.data?.claims) return response;
  if (!answer || isAuthRetryableFetchError(answer.error)) return oneMoment(); // nobody is signed out because the service is busy

  const away = NextResponse.redirect(new URL("/sign-in", request.url));
  for (const cookie of response.cookies.getAll()) away.cookies.set(cookie);
  return away;
}

/** The cookies stay as they are, so the next try can still succeed. */
const oneMoment = () =>
  new NextResponse(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>One moment</title>
<meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="${4 + Math.floor(Math.random() * 5)}">
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;padding:24px;background:#121110;color:#f3efe9;font:18px/1.5 system-ui,sans-serif}</style>
</head><body><h1>One moment</h1><p>Many people are here right now. This page opens by itself in a few seconds.</p></body></html>`,
    {
      status: 503,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "retry-after": "5",
      },
    },
  );
