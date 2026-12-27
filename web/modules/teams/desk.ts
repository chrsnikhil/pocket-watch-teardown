import type { CardPerson } from "@/modules/card/person";
import type { Look } from "@/modules/card/traits";
import type { CheckIn, CheckInDraft } from "@/modules/checkin/checkIn";
import type { CheckInState } from "@/modules/event/clock";
import { type Day, DAYS, type TrackName } from "@/modules/event/config";
import type { HelpRequest } from "@/modules/mentoring/help";
import type { Project, ProjectState, Submission } from "@/modules/submissions/project";

/** A check-in as the database stores it. An excused day may have no work in it. */
export interface StoredCheckIn {
  day: Day;
  work: CheckInDraft["work"] | null;
  line: string | null;
  mood: CheckInDraft["mood"] | null;
  late: boolean;
  excused: boolean;
}
export interface DeskMember {
  id: string;
  name: string;
  section: string;
  look: Partial<Look>;
  joined: boolean;
  me: boolean;
  checkIns: StoredCheckIn[];
}
export interface DeskTeam {
  id: string;
  number: number;
  code: string;
  name: string;
  track: TrackName;
  /** What the track asks for. Empty until the event starts, and whenever the organisers have written nothing. */
  brief: string;
  projectState: ProjectState;
  project: Project | null;
  submission: Submission | null;
  /** The name of the mentor who looks after this team, if one does. */
  mentor: string | null;
  help: HelpRequest[];
  members: DeskMember[];
}
/** What the database function my_desk returns. `days` is the state of each day by the server's clock; the deadline is this team's own. */
export interface Desk {
  startsAt: string;
  deadlineAt: string;
  days: CheckInState[];
  team: DeskTeam | null;
}

export type Mark = "wound" | "late" | "excused" | "missed" | "waiting" | "upcoming";
export const MARK_LABEL: Record<Mark, string> = {
  wound: "Wound",
  late: "Late",
  excused: "Excused",
  missed: "Missed",
  waiting: "Not yet",
  upcoming: "Later",
};

export function markOf(
  checkIns: readonly Pick<StoredCheckIn, "day" | "late" | "excused">[],
  day: Day,
  state: CheckInState,
): Mark {
  const found = checkIns.find((c) => c.day === day);
  if (found) return found.excused ? "excused" : found.late ? "late" : "wound";
  return state === "closed" ? "missed" : state === "early" ? "upcoming" : "waiting";
}

export const accepts = (state: CheckInState) => state === "open" || state === "late";

/** The day to show first: the one that closes soonest and still needs winding, then the current one, then the next. */
export function dayToShow(days: readonly CheckInState[], mine: readonly { day: Day }[]): Day {
  const accepting = DAYS.filter((d) => accepts(days[d - 1]));
  return (
    accepting.find((d) => !mine.some((c) => c.day === d)) ??
    accepting.at(-1) ??
    DAYS.find((d) => days[d - 1] === "early") ??
    3
  );
}

export const asCheckIn = (c: StoredCheckIn | undefined): CheckIn | undefined =>
  c?.work && c.line && c.mood
    ? { day: c.day, work: c.work, line: c.line, mood: c.mood, late: c.late }
    : undefined;

export function cardPeople({
  name,
  number,
  track,
  members,
}: Pick<DeskTeam, "name" | "number" | "track" | "members">): CardPerson[] {
  return members.map((m, index) => ({
    name: m.name,
    team: name,
    teamNumber: number,
    track,
    year: m.section,
    index,
    of: members.length,
    days: m.checkIns.length,
    look: m.look,
    mates: members.filter((other) => other !== m).map((other) => other.name),
  }));
}
