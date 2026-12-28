import { wait } from "@/lib/wait";

const addressOf = (input: RequestInfo | URL) => (input instanceof Request ? input.url : `${input}`);

/**
 * The sign-in service answers 429 when many people share one address, as a college or a phone network does. Its library would
 * then forget a session that is about to be renewed and sign the person out. A 503 makes it wait and try again.
 */
export const politeFetch: typeof fetch = async (input, init) => {
  const answer = await fetch(input, init);
  return answer.status === 429 && addressOf(input).includes("grant_type=refresh_token")
    ? new Response(null, { status: 503 })
    : answer;
};

const LONGEST = 8_000;
const PAUSES = [300, 900];
/**
 * For the pages' own server, which only reads: nothing waits for ever, and a stumble of the database is tried again before
 * anybody sees it. Never use it for writing, because a request whose answer was lost may have been carried out.
 */
export const serverFetch: typeof fetch = async (input, init) => {
  const ask = () => politeFetch(input, { ...init, signal: AbortSignal.timeout(LONGEST) });
  if (addressOf(input).includes("/auth/v1/")) return ask(); // its library tries again by itself
  for (const pause of PAUSES) {
    const answer = await ask().catch((e: Error) => {
      if (e.name === "TimeoutError") throw e; // a database this slow has too much to do already
      return null;
    });
    if (answer && answer.status < 500) return answer;
    await wait(pause);
  }
  return ask();
};
