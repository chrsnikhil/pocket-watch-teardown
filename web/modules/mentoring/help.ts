import { dayText, timeText } from "@/modules/event/clock";
import type { TrackName } from "@/modules/event/config";

export type HelpStatus = "open" | "claimed" | "closed";
/** One thing said in a question's conversation. */
export interface Message {
  id: number;
  /** From a mentor, not from the team. */
  mentor: boolean;
  by: string;
  body: string;
  at: string;
}
/** A question as its own team sees it. */
export interface HelpRequest {
  id: string;
  body: string;
  status: HelpStatus;
  mentor: string | null;
  closedBy: "team" | "mentor" | null;
  at: string;
  messages: Message[];
}
/** A question as mentors see it. */
export interface Question {
  id: string;
  team: string;
  status: HelpStatus;
  body: string;
  by: string;
  askedAt: string;
  /** Since when the team has been waiting: later than askedAt if they had to ask again. */
  since: string;
  closedAt: string | null;
  closedBy: "team" | "mentor" | null;
  /** Who took it. On an open question, who helped before the team asked again. */
  mentor: string | null;
  mine: boolean;
  messages: Message[];
}
export interface MentoredTeam {
  id: string;
  number: number;
  name: string;
  track: TrackName;
  /** The team asked for a mentor when it registered. */
  asked: boolean;
  project: string;
  pitch: string;
  live: string;
  repo: string;
  handedIn: boolean;
  /** Who looks after this team. */
  mentor: string | null;
  mine: boolean;
  /** There only while the reader is helping this team or looks after it. */
  phone: string | null;
  members: string[];
  lines: { day: number; by: string; line: string; stuck: boolean }[];
}
/** What the database function mentor_desk returns. Questions come with the longest wait first. */
export interface MentorDesk {
  /** The database's clock when it answered. */
  now: string;
  startsAt: string;
  briefs: Partial<Record<TrackName, string>>;
  questions: Question[];
  teams: MentoredTeam[];
}

const MINUTE = 60_000;
export const minutesSince = (since: string, now: number) =>
  Math.max(0, (now - Date.parse(since)) / MINUTE);
/** After this many minutes, a team has waited too long. */
export const TOO_LONG = 30;

/** How long a team has waited, in the fewest words. */
export function waited(since: string, now: number): string {
  const minutes = Math.floor(minutesSince(since, now));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min`;
  return minutes < 60 * 24
    ? `${Math.floor(minutes / 60)} h ${minutes % 60} min`
    : `${Math.floor(minutes / 1440)} d ${Math.floor((minutes % 1440) / 60)} h`;
}
/** "9:12 PM" for today, and with its day before that. */
export function saidAt(at: string, now: number): string {
  const [then, today] = [new Date(at), new Date(now)];
  return dayText(then) === dayText(today) ? timeText(then) : `${dayText(then)}, ${timeText(then)}`;
}

/** The team spoke last, so the next word is the mentor's. */
export const awaitsMentor = ({ messages }: Pick<Question, "messages">) =>
  messages.at(-1)?.mentor === false;
export const isWaiting = ({ status }: Pick<Question, "status">) => status === "open";
export const isHelping = ({ status, mine }: Pick<Question, "status" | "mine">) =>
  status === "claimed" && mine;

/** What a mentor should hear about: teams that began to wait, and teams that wrote back to them. */
export function news(before: MentorDesk, after: MentorDesk): { asked: boolean; replied: boolean } {
  const waits = new Set(before.questions.filter(isWaiting).map((q) => q.id + q.since));
  const heard = new Map(before.questions.map((q) => [q.id, q.messages.length]));
  return {
    asked: after.questions.some((q) => isWaiting(q) && !waits.has(q.id + q.since)),
    replied: after.questions.some(
      (q) =>
        isHelping(q) &&
        q.messages.slice(heard.get(q.id) ?? q.messages.length).some((m) => !m.mentor),
    ),
  };
}
