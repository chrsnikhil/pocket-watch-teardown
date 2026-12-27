import { Refused } from "@/lib/refused";
import type { Day } from "@/modules/event/config";

export const WORK = [
  ["code", "Code"],
  ["design", "Design"],
  ["research", "Research"],
  ["slides", "Slides"],
] as const;
export const MOODS = [
  ["on_track", "On track"],
  ["stuck", "Stuck"],
] as const;
export const LINE_MAX = 120;

export interface CheckInDraft {
  work: (typeof WORK)[number][0];
  line: string;
  mood: (typeof MOODS)[number][0];
}
export interface CheckIn extends CheckInDraft {
  day: Day;
  late: boolean;
}

/** A refusal from the server, in words for the student. Anything else that goes wrong counts as "not sent". */
export class CheckInRefused extends Refused {}

const REFUSALS: Record<string, string> = {
  too_early: "This day has not started yet.",
  closed: "This day is closed. Ask an EICON organiser to excuse it.",
  not_in_team: "Confirm your team first, then wind the watch.",
  bad_input: "Write one line about your work, up to 120 characters.",
  "permission denied":
    "You are signed out. Reload this page to sign in again. Your line is kept on this device.",
};
/** Turns an error raised by the database into a refusal, or null when it is not one. */
export const refusalFrom = (message: string) => {
  const code = Object.keys(REFUSALS).find((c) => message.includes(c));
  return code ? new CheckInRefused(REFUSALS[code]) : null;
};

export const lineProblem = (line: string) => {
  const length = line.trim().length;
  return length === 0
    ? "Write one line about your work first."
    : length > LINE_MAX
      ? `Shorten your line to ${LINE_MAX} characters.`
      : null;
};
