import { refuser } from "@/lib/refused";
import { browserClient, patience } from "@/lib/supabase/browser";
import type { MentorDesk } from "./help";

const refuse = refuser({
  too_many: "Your team already has three open questions. Mark one as solved, or wait for a mentor.",
  too_long: "This conversation is full. Finish it, and ask a new question.",
  bad_input: "Write a little more, or a little less. A question needs at least five letters.",
  already_taken: "Another mentor was a moment faster.",
  finished: "This question has just been finished.",
  not_allowed: "This is no longer yours to change. Reload the page.",
  not_in_team: "Your place in this team has changed. Reload this page.",
  "permission denied": "You are signed out. Reload this page to sign in again.",
});
const client = browserClient;

/** A change in any of these is a reason to read a conversation again. */
export const TALK_TABLES = ["help_requests", "help_messages"];

export const askForHelp = async (body: string) =>
  refuse((await client().rpc("ask_for_help", { p_body: body }).abortSignal(patience())).error);
export const askAgain = async (id: string, body: string) =>
  refuse(
    (await client().rpc("ask_again", { p_id: id, p_body: body }).abortSignal(patience())).error,
  );
export const closeHelp = async (id: string) =>
  refuse((await client().rpc("close_help", { p_id: id }).abortSignal(patience())).error);
/** Said by a student in their team's question, or by the mentor who took it. */
export const sayInHelp = async (id: string, body: string) =>
  refuse(
    (await client().rpc("say_in_help", { p_id: id, p_body: body }).abortSignal(patience())).error,
  );

export const claimHelp = async (id: string) =>
  refuse((await client().rpc("claim_help", { p_id: id }).abortSignal(patience())).error);
export const releaseHelp = async (id: string) =>
  refuse((await client().rpc("release_help", { p_id: id }).abortSignal(patience())).error);
/** Last words are welcome but not needed. */
export const finishHelp = async (id: string, body: string) =>
  refuse(
    (await client().rpc("finish_help", { p_id: id, p_body: body }).abortSignal(patience())).error,
  );
export const lookAfter = async (team: string, on: boolean) =>
  refuse(
    (await client().rpc("look_after", { p_team: team, p_on: on }).abortSignal(patience())).error,
  );
export async function loadMentorDesk(): Promise<MentorDesk> {
  const { data, error } = await client().rpc("mentor_desk").abortSignal(patience());
  refuse(error);
  return data as unknown as MentorDesk;
}
