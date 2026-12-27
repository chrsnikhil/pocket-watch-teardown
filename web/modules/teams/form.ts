import { EVENT, type TrackName } from "@/modules/event/config";
import { parseCsv } from "./csv";

export interface FormMember {
  name: string;
  email: string;
  section: string;
}
/** One registration, in the shape that the database function import_teams accepts. The first member leads. */
export interface FormTeam {
  name: string;
  track: TrackName;
  phone: string;
  mentor: boolean;
  query: string;
  members: FormMember[];
}
export interface Problem {
  row: number;
  team: string;
  message: string;
}

const tidy = (s: string) => s.normalize("NFC").trim().replace(/\s+/g, " ");
export const normalizeEmail = (s: string) => s.trim().toLowerCase();
const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const OWN_IDEA: TrackName = "Student Innovation";

/** Reads the responses of the Google Form, from the downloaded file or copied straight out of the sheet. Rows are numbered as the spreadsheet shows them. */
export function teamsFromForm(sheet: string): { teams: FormTeam[]; problems: Problem[] } {
  const [head = [], ...rows] = parseCsv(sheet, /^[^\n,"]*\t/.test(sheet) ? "\t" : ",");
  const columns = new Map(head.map((h, i) => [tidy(h).toLowerCase(), i]));
  const column = (title: string) => {
    const i = columns.get(title.toLowerCase());
    if (i === undefined)
      throw new Error(
        `This does not look like the registration sheet: there is no "${title}" column.`,
      );
    return i;
  };
  const at = {
    team: column("Team Name"),
    phone: column("Team Leader WhatsApp Number"),
    track: column("Preferred Track"),
    mentor: column("Do you need mentor support?"),
    query: column("Queries If any"),
  };
  const places = ["Team Leader", "Team Member 2", "Team Member 3", "Team Member 4"].map((who) => ({
    name: column(who),
    email: column(`${who} Email (College email)`),
    section: column(`${who} Year & Section`),
  }));

  const problems: Problem[] = [];
  const read: { row: number; team: FormTeam }[] = [];
  rows.forEach((cells, i) => {
    const row = i + 2;
    const cell = (c: number) => tidy(cells[c] ?? "");
    const name = cell(at.team);
    const report = (message: string) => {
      problems.push({ row, team: name, message });
    };
    if (cells.every((c) => !c.trim())) return;
    if (!name) return report("No team name");
    const members: FormMember[] = [];
    for (const [n, place] of places.entries()) {
      const who = n ? `Member ${n + 1}` : "The leader";
      const member = {
        name: cell(place.name),
        email: normalizeEmail(cell(place.email)),
        section: cell(place.section),
      };
      if (!member.name && !member.email) {
        if (n < EVENT.team.min) return report(`${who} is missing`);
        continue;
      }
      if (!member.email) return report(`${who} has a name but no email address`);
      if (!looksLikeEmail(member.email))
        return report(`${who} has no working email address: ${member.email}`);
      if (!member.name) return report(`${who} has an email address but no name`);
      if (members.some((m) => m.email === member.email))
        return report(`${member.email} is written twice in this team`);
      members.push(member);
    }
    const wanted = cell(at.track);
    const known = EVENT.tracks.find((t) => t.name.toLowerCase() === wanted.toLowerCase());
    if (!wanted) return report("No track chosen");
    if (!known) report(`Track "${wanted}" is not on the list, placed under ${OWN_IDEA}`);
    read.push({
      row,
      team: {
        name,
        track: known?.name ?? OWN_IDEA,
        phone: cell(at.phone),
        mentor: cell(at.mentor).toLowerCase() === "yes",
        query: cell(at.query),
        members,
      },
    });
  });

  const latest = new Map(read.map((r) => [r.team.members[0].email, r.row]));
  const teamOf = new Map<string, string>();
  const teams: FormTeam[] = [];
  for (const { row, team } of read) {
    const newest = latest.get(team.members[0].email)!;
    if (newest !== row) {
      problems.push({
        row,
        team: team.name,
        message: `Sent again in row ${newest}, which is used instead`,
      });
      continue;
    }
    const taken = team.members.find((m) => teamOf.has(m.email));
    if (taken) {
      problems.push({
        row,
        team: team.name,
        message: `${taken.email} is already in ${teamOf.get(taken.email)}`,
      });
      continue;
    }
    for (const m of team.members) teamOf.set(m.email, team.name);
    teams.push(team);
  }
  return { teams, problems: problems.sort((a, b) => a.row - b.row) };
}
