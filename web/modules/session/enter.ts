import { Refused, refuser } from "@/lib/refused";
import { browserClient, patience } from "@/lib/supabase/browser";
import { wait } from "@/lib/wait";
import type { TrackName } from "@/modules/event/config";

export interface FoundTeam {
  number: number;
  name: string;
  track: TrackName;
  members: { id: string; name: string; joined: boolean }[];
}

const refuse = refuser({
  bad_code: "That code does not work. Check it with your team leader, or ask an EICON organiser.",
  weak_password: "That password is too short, or far too long.",
});
/** Students have no email account here. Each place has an address of its own that goes nowhere. */
export const addressOf = (member: string) => `${member}@students.web-works.invalid`;

export async function openTeam(code: string): Promise<FoundTeam> {
  const { data, error } = await browserClient()
    .rpc("open_team", { p_code: code })
    .abortSignal(patience());
  refuse(error);
  return data as unknown as FoundTeam;
}

const QUEUE = [2, 3, 4, 6, 8, 10, 12].map((s) => s * 1000);
/**
 * The sign-in service lets about thirty people in at once from one network, then one every two seconds. When it is busy this
 * waits in line by itself, and tells the reader so through `say`.
 */
export async function signIn(
  email: string,
  password: string,
  wrong: string,
  say?: (words: string) => void,
) {
  const enter = async () =>
    (await browserClient().auth.signInWithPassword({ email, password })).error;
  let error = await enter();
  for (const pause of QUEUE) {
    if (!error?.status || (error.status !== 429 && error.status < 500)) break;
    say?.("Many people are signing in right now. Keep this page open, it goes on by itself.");
    await wait(pause);
    error = await enter();
  }
  if (!error) return;
  if (error.code === "invalid_credentials") throw new Refused(wrong);
  if (error.status === 429)
    throw new Refused(
      "Too many people are signing in from this network. Try again in a minute, or use mobile data.",
    );
  throw error;
}

/** Takes a place for the first time. If the answer was lost on the way, trying again simply signs in. */
export async function takePlace(
  code: string,
  member: string,
  password: string,
  say?: (words: string) => void,
) {
  const { error } = await browserClient()
    .rpc("join_team", { p_code: code, p_member: member, p_password: password })
    .abortSignal(patience());
  const taken = error?.message.includes("taken");
  if (!taken) refuse(error);
  await signIn(
    addressOf(member),
    password,
    taken
      ? "Someone has already taken this place. If it was not you, tell an organiser."
      : "That did not work. Please try again.",
    say,
  );
}
