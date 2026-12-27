import { type CheckInState, checkInWindow, timeText } from "@/modules/event/clock";
import { type Day, DAYS, EVENT, type TrackName } from "@/modules/event/config";
import {
  missing as missingParts,
  type Project,
  REQUIRED,
  type Submission,
} from "@/modules/submissions/project";
import { joinLink, showCode, teamId } from "@/modules/teams/code";
import { accepts, MARK_LABEL, markOf, type StoredCheckIn } from "@/modules/teams/desk";

export interface AdminCheckIn extends StoredCheckIn {
  reason: string | null;
}
export interface AdminMember {
  id: string;
  position: number;
  name: string;
  email: string;
  section: string;
  joined: boolean;
  checkIns: AdminCheckIn[];
}
export interface AdminTeam {
  id: string;
  number: number;
  name: string;
  track: TrackName;
  wantsMentor: boolean;
  phone: string | null;
  query: string | null;
  code: string;
  codeSentAt: string | null;
  /** Set only when this team was given more time than the others. */
  deadlineAt: string | null;
  deadlineReason: string;
  project: Project | null;
  submissions: Submission[];
  members: AdminMember[];
}
/** What the database function admin_desk returns. */
export interface AdminDesk {
  startsAt: string;
  deadlineAt: string;
  days: CheckInState[];
  teams: AdminTeam[];
}

export const FILTERS = {
  all: "All teams",
  missing: "Not wound",
  stuck: "Stuck",
  unsent: "Code not sent",
  waiting: "Not joined",
  unfinished: "Not handed in",
  mentor: "Wants a mentor",
} as const;
export type Filter = keyof typeof FILTERS;

const checkInOn = (m: AdminMember, day: Day) => m.checkIns.find((c) => c.day === day);
export const missingOn = (t: AdminTeam, day: Day) => t.members.filter((m) => !checkInOn(m, day));
export const stuckOn = (t: AdminTeam, day: Day) =>
  t.members.filter((m) => checkInOn(m, day)?.mood === "stuck");

export function passes(t: AdminTeam, filter: Filter, day: Day): boolean {
  switch (filter) {
    case "all":
      return true;
    case "missing":
      return missingOn(t, day).length > 0;
    case "stuck":
      return stuckOn(t, day).length > 0;
    case "waiting":
      return t.members.some((m) => !m.joined);
    case "unsent":
      return !t.codeSentAt && t.members.some((m) => !m.joined);
    case "unfinished":
      return !t.submissions.length;
    case "mentor":
      return t.wantsMentor;
  }
}
/** Every word must appear somewhere in the team: its ID, name, track, project, or a member's name or email. */
export function finds(t: AdminTeam, search: string): boolean {
  const text = [
    teamId(t.number),
    t.name,
    t.track,
    t.project?.name ?? "",
    ...t.members.flatMap((m) => [m.name, m.email]),
  ]
    .join(" ")
    .toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

const inWords = new Intl.ListFormat("en-IN");
export const timesOf = ({ startsAt, deadlineAt }: Pick<AdminDesk, "startsAt" | "deadlineAt">) => ({
  start: new Date(startsAt),
  deadline: new Date(deadlineAt),
});
export function reminder(
  t: AdminTeam,
  day: Day,
  desk: Pick<AdminDesk, "startsAt" | "deadlineAt" | "days">,
  site: string,
): string {
  const missing = missingOn(t, day);
  const names = inWords.format(missing.map((m) => m.name));
  const { closes, lateUntil } = checkInWindow(day, timesOf(desk));
  const until =
    desk.days[day - 1] === "late"
      ? `It is still open until ${timeText(lateUntil)}, marked late.`
      : `It closes at ${timeText(closes)}.`;
  return `Hi ${t.name}! ${names} still need${missing.length === 1 ? "s" : ""} to wind the ${EVENT.name} watch for Day ${day}. It takes a minute: ${site}/me\n${until}`;
}
/** A WhatsApp link for an Indian mobile number typed in any common way, or null. */
export function whatsApp(phone: string | null, text: string): string | null {
  const digits = (phone ?? "").replace(/\D/g, "").replace(/^(0|91)(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(digits)
    ? `https://wa.me/91${digits}?text=${encodeURIComponent(text)}`
    : null;
}

export function attendanceRows({ teams, days }: AdminDesk): string[][] {
  const cell = (m: AdminMember, day: Day) => {
    const c = checkInOn(m, day);
    const mark = MARK_LABEL[markOf(m.checkIns, day, days[day - 1])];
    return [mark, c?.excused ? c.reason : c?.line].filter(Boolean).join(": ");
  };
  return [
    [
      "Team ID",
      "Team",
      "Track",
      "Member",
      "Email",
      "Year and section",
      "Joined",
      ...DAYS.map((d) => `Day ${d}`),
    ],
    ...teams.flatMap((t) =>
      t.members.map((m) => [
        teamId(t.number),
        t.name,
        t.track,
        m.name,
        m.email,
        m.section,
        m.joined ? "Yes" : "No",
        ...DAYS.map((d) => cell(m, d)),
      ]),
    ),
  ];
}
export const canRemind = (t: AdminTeam, day: Day, state: CheckInState) =>
  accepts(state) && missingOn(t, day).length > 0;

/** A date and time field has no time zone, so the admin always reads and types India time, wherever they are. */
export const toIndiaField = (iso: string) =>
  new Date(new Date(iso).getTime() + 5.5 * 3_600_000).toISOString().slice(0, 16);
export const fromIndiaField = (value: string) => new Date(`${value}:00+05:30`).toISOString();

/** One row a team, for sending every code at once with a mail merge. */
export const codeRows = ({ teams }: Pick<AdminDesk, "teams">, site: string) => [
  ["Team ID", "Team", "Leader", "Email", "WhatsApp", "Team code", "Link"],
  ...teams.map((t) => {
    const leader = t.members[0];
    return [
      teamId(t.number),
      t.name,
      leader?.name ?? "",
      leader?.email ?? "",
      t.phone ?? "",
      showCode(t.code),
      joinLink(site, t.code),
    ];
  }),
];

/** Where a team's project stands, in a few words. */
export function projectText({
  project,
  submissions,
}: Pick<AdminTeam, "project" | "submissions">): string {
  if (submissions.length) return `Version ${submissions[0].version} handed in`;
  return project
    ? `${REQUIRED.length - missingParts(project).length} of ${REQUIRED.length} parts ready`
    : "Not started";
}
export const projectRows = ({ teams }: Pick<AdminDesk, "teams">) => [
  [
    "Team ID",
    "Team",
    "Track",
    "Members",
    "Status",
    "Handed in at",
    "Project",
    "In one line",
    "Problem",
    "Live link",
    "Code link",
    "Demo video",
  ],
  ...teams.map((t) => {
    const p = t.submissions[0]?.project ?? t.project;
    return [
      teamId(t.number),
      t.name,
      t.track,
      t.members.map((m) => m.name).join(", "),
      projectText(t),
      t.submissions[0] ? toIndiaField(t.submissions[0].at).replace("T", " ") : "",
      p?.name ?? "",
      p?.pitch ?? "",
      p?.problem ?? "",
      p?.live_url ?? "",
      p?.repo_url ?? "",
      p?.video_url ?? "",
    ];
  }),
];
