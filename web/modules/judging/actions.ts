import { refuser } from "@/lib/refused";
import { browserClient, patience } from "@/lib/supabase/browser";
import type { JudgeDesk, Marks } from "./judging";

const refuse = refuser({
  not_allowed: "Only judges can do this. Reload the page to sign in again.",
  not_handed_in: "This version is no longer there. Reload the page.",
  "check constraint": "One of the marks is above its limit, or the note is too long.",
  "permission denied": "You are signed out. Reload this page to sign in again.",
});

/** A change in either is a reason to read the projects again. */
export const JUDGE_TABLES = ["scores", "submissions"];

export async function loadJudgeDesk(): Promise<JudgeDesk> {
  const { data, error } = await browserClient().rpc("judge_desk").abortSignal(patience());
  refuse(error);
  return data as unknown as JudgeDesk;
}
export const saveScore = async (team: string, version: number, marks: Marks, note: string) =>
  refuse(
    (
      await browserClient()
        .rpc("save_score", { p_team: team, p_version: version, p_marks: marks, p_note: note })
        .abortSignal(patience())
    ).error,
  );
