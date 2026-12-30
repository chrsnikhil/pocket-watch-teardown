import { EVENT, type TrackName } from "@/modules/event/config";
import type { Submission } from "@/modules/submissions/project";
import { teamId } from "@/modules/teams/code";

export type Criterion = (typeof EVENT.scoring)[number]["key"];
export type Marks = Record<Criterion, number>;
export interface Score {
  judge: string;
  mine: boolean;
  /** The version that this judge was looking at. */
  version: number;
  at: string;
  note: string;
  marks: Marks;
}
export interface JudgedTeam {
  id: string;
  number: number;
  name: string;
  track: TrackName;
  closesAt: string;
  brief: string | null;
  members: string[];
  submission: Submission;
  checkIns: { day: number; by: string; line: string; late: boolean }[];
  /** A judge receives only their own marks. An admin receives everybody's. */
  scores: Score[];
}
/** What the database function judge_desk returns. */
export interface JudgeDesk {
  deadlineAt: string;
  canScore: boolean;
  /** How many teams there are, handed in or not. */
  all: number;
  /** Null for a judge, who is not told what the others think. */
  judges: { id: string; name: string }[] | null;
  teams: JudgedTeam[];
}

export const total = (marks: Marks) => EVENT.scoring.reduce((sum, { key }) => sum + marks[key], 0);
export const mine = (t: JudgedTeam) => t.scores.find((s) => s.mine);
/** The team handed in again after these marks were given. */
export const outdated = (t: JudgedTeam, s: Score) => s.version < t.submission.version;

/** Reads the five boxes. Null while one is empty or holds something that is not a whole number within its limit. */
export function readMarks(typed: Record<Criterion, string>): Marks | null {
  const marks = {} as Marks;
  for (const { key, points } of EVENT.scoring) {
    const text = typed[key].trim();
    if (!/^\d+$/.test(text) || Number(text) > points) return null;
    marks[key] = Number(text);
  }
  return marks;
}

export interface Result {
  team: JudgedTeam;
  /** Null until somebody has given marks. Teams with the same average share a place. */
  place: number | null;
  average: number | null;
}
/** Every judge counts the same: the average of their totals, best first. */
export function results(teams: JudgedTeam[]): Result[] {
  const rows = teams
    .map((team) => ({
      team,
      average: team.scores.length
        ? team.scores.reduce((sum, s) => sum + total(s.marks), 0) / team.scores.length
        : null,
    }))
    .sort((a, b) => (b.average ?? -1) - (a.average ?? -1) || a.team.number - b.team.number);
  return rows.map((r) => ({
    ...r,
    place: r.average === null ? null : 1 + rows.findIndex((x) => x.average === r.average),
  }));
}
export const averageText = (n: number | null) => (n === null ? "" : String(+n.toFixed(1)));

export function resultRows({ teams, judges }: Pick<JudgeDesk, "teams" | "judges">): string[][] {
  const staff = judges ?? [];
  return [
    [
      "Place",
      "Average out of 100",
      "Judges",
      "Team ID",
      "Team",
      "Track",
      "Project",
      "Members",
      ...staff.flatMap(({ name }) => [
        `${name}: total`,
        ...EVENT.scoring.map((s) => `${name}: ${s.name}`),
        `${name}: note`,
      ]),
    ],
    ...results(teams).map(({ team, place, average }) => [
      place === null ? "" : String(place),
      averageText(average),
      `${team.scores.length} of ${staff.length}`,
      teamId(team.number),
      team.name,
      team.track,
      team.submission.project.name,
      team.members.join(", "),
      ...staff.flatMap(({ id }) => {
        const s = team.scores.find((x) => x.judge === id);
        return s
          ? [
              String(total(s.marks)),
              ...EVENT.scoring.map(({ key }) => String(s.marks[key])),
              s.note,
            ]
          : Array<string>(EVENT.scoring.length + 2).fill("");
      }),
    ]),
  ];
}
