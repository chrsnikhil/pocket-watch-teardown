import { refuser } from "@/lib/refused";
import { browserClient, patience } from "@/lib/supabase/browser";
import type { Look } from "@/modules/card/traits";
import { type CheckIn, type CheckInDraft, refusalFrom } from "@/modules/checkin/checkIn";
import type { Day } from "@/modules/event/config";
import { asCheckIn, type StoredCheckIn } from "./desk";

const refuse = refuser({
  not_in_team: "Your place in this team has changed. Reload this page.",
  "permission denied": "You are signed out. Reload this page to sign in again.",
});

export async function windWatch(day: Day, { work, line, mood }: CheckInDraft): Promise<CheckIn> {
  const { data, error } = await browserClient()
    .rpc("check_in", { p_day: day, p_work: work, p_line: line, p_mood: mood })
    .abortSignal(patience());
  if (error) throw refusalFrom(error.message) ?? new Error(error.message);
  return asCheckIn(data as StoredCheckIn)!;
}
export async function saveLook(look: Look) {
  refuse(
    (
      await browserClient()
        .rpc("set_card_look", { p_look: { ...look } })
        .abortSignal(patience())
    ).error,
  );
}
