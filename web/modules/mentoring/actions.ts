import { refuser } from "@/lib/refused";
import { browserClient, patience } from "@/lib/supabase/browser";
import type { HelpItem } from "./help";

const refuse = refuser({
  too_many: "Your team already has three open questions. Mark one as solved, or wait for a mentor.",
  bad_input: "Write at least a few words, up to 500 characters.",
  already_taken: "Another mentor has just taken this one.",
  not_allowed: "This request is not yours to change. Reload the page.",
  not_in_team: "Your place in this team has changed. Reload this page.",
  "permission denied": "You are signed out. Reload this page to sign in again.",
});
const client = browserClient;

export const askForHelp = async (body: string) =>
  refuse((await client().rpc("ask_for_help", { p_body: body }).abortSignal(patience())).error);
export const closeHelp = async (id: string) =>
  refuse((await client().rpc("close_help", { p_id: id }).abortSignal(patience())).error);

export const claimHelp = async (id: string) =>
  refuse((await client().rpc("claim_help", { p_id: id }).abortSignal(patience())).error);
export const releaseHelp = async (id: string) =>
  refuse((await client().rpc("release_help", { p_id: id }).abortSignal(patience())).error);
export const answerHelp = async (id: string, answer: string) =>
  refuse(
    (await client().rpc("answer_help", { p_id: id, p_answer: answer }).abortSignal(patience()))
      .error,
  );
export async function loadQueue(): Promise<HelpItem[]> {
  const { data, error } = await client().rpc("mentor_desk").abortSignal(patience());
  refuse(error);
  return data as unknown as HelpItem[];
}
