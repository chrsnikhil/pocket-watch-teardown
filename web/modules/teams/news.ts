import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { fingerprint } from "@/lib/fingerprint";
import { browserClient, patience } from "@/lib/supabase/browser";

let shown = "";
/** Remembers what the page on screen was made from. */
export const nowShowing = (print: string) => void (shown = print);

/**
 * Reads the team's data straight from the database and calls `refresh` only when it is not what the page shows. The page is
 * then never rebuilt for nothing, and never replaced by an error: without an answer it simply stays as it is.
 */
export async function lookForNews(refresh: () => void) {
  const client = browserClient();
  const { data, error } = await client.auth.getSession();
  if (error && isAuthRetryableFetchError(error)) return;
  if (!data.session) return refresh(); // signed out: the server shows the way to the sign-in page
  const desk = await client.rpc("my_desk").abortSignal(patience());
  if (!desk.error && fingerprint(desk.data) !== shown) refresh();
}
