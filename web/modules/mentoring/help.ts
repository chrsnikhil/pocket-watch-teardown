import type { TrackName } from "@/modules/event/config";

export type HelpStatus = "open" | "claimed" | "closed";
/** A request as its own team sees it. */
export interface HelpRequest {
  id: string;
  body: string;
  status: HelpStatus;
  mentor: string | null;
  answer: string;
  at: string;
}
/** A request as a mentor sees it. The phone number is there only for the mentor who took it. */
export interface HelpItem {
  id: string;
  status: HelpStatus;
  body: string;
  day: number;
  createdAt: string;
  closedAt: string | null;
  answer: string;
  by: string;
  claimedName: string | null;
  mine: boolean;
  team: {
    number: number;
    name: string;
    track: TrackName;
    project: string;
    live: string;
    repo: string;
  };
  phone: string | null;
  lines: { day: number; name: string; line: string }[];
}

/** How long a team has waited, in the fewest words. */
export function waited(since: string, now: number): string {
  const minutes = Math.max(0, Math.floor((now - Date.parse(since)) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min`;
  return minutes < 60 * 24
    ? `${Math.floor(minutes / 60)} h ${minutes % 60} min`
    : `${Math.floor(minutes / 1440)} d ${Math.floor((minutes % 1440) / 60)} h`;
}
