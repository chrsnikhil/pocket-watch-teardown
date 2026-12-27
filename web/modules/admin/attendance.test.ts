import { describe, expect, it } from "vitest";
import {
  type AdminMember,
  type AdminTeam,
  attendanceRows,
  finds,
  fromIndiaField,
  passes,
  reminder,
  toIndiaField,
  whatsApp,
} from "./attendance";

const member = (
  name: string,
  checkIns: Partial<AdminMember["checkIns"][number]>[] = [],
  joined = true,
): AdminMember => ({
  id: name,
  position: 0,
  name,
  email: `${name.toLowerCase()}@licet.ac.in`,
  section: "1st Year CSE-A",
  joined,
  checkIns: checkIns.map((c) => ({
    day: 1,
    work: "code",
    line: "Built it",
    mood: "on_track",
    late: false,
    excused: false,
    reason: null,
    ...c,
  })),
});
const team = (over: Partial<AdminTeam> = {}): AdminTeam => ({
  id: "t",
  number: 4,
  name: "Null Pointers",
  track: "Student Innovation",
  wantsMentor: false,
  phone: "90000 00001",
  query: "",
  code: "K7QM4TXP",
  codeSentAt: null,
  deadlineAt: null,
  deadlineReason: "",
  project: null,
  submissions: [],
  members: [member("Asha", [{}]), member("Kabir")],
  ...over,
});

describe("finding teams", () => {
  it("searches names, tracks, members and emails, in any order", () => {
    for (const s of ["", "ww-04", "null", "pointers NULL", "kabir@licet", "innovation asha"])
      expect(finds(team(), s), s).toBe(true);
    expect(finds(team(), "null meena")).toBe(false);
  });
  it("filters by what needs attention", () => {
    expect(passes(team(), "missing", 1)).toBe(true);
    expect(passes(team({ members: [member("Asha", [{}])] }), "missing", 1)).toBe(false);
    expect(passes(team({ members: [member("Asha", [{ mood: "stuck" }])] }), "stuck", 1)).toBe(true);
    expect(passes(team({ members: [member("Asha", [{ mood: "stuck" }])] }), "stuck", 2)).toBe(
      false,
    );
    expect(passes(team({ members: [member("Asha", [], false)] }), "waiting", 1)).toBe(true);
    expect([
      passes(team({ members: [member("Asha", [], false)] }), "unsent", 1),
      passes(team({ codeSentAt: "2026-12-28", members: [member("Asha", [], false)] }), "unsent", 1),
      passes(team(), "unsent", 1),
    ]).toEqual([true, false, false]);
  });
});

describe("reminders", () => {
  const desk = (...days: ("early" | "open" | "late" | "closed")[]) => ({
    startsAt: "2026-12-29T03:30:00Z",
    deadlineAt: "2026-12-31T12:30:00Z",
    days,
  });
  it("name only those who still need to wind, and say when it closes", () => {
    expect(reminder(team(), 1, desk("open"), "https://x.y")).toBe(
      "Hi Null Pointers! Kabir still needs to wind the Web Works watch for Day 1. It takes a minute: https://x.y/me\nIt closes at midnight.",
    );
    const two = team({ members: [member("Asha"), member("Kabir")] });
    expect(reminder(two, 1, desk("late", "open"), "")).toMatch(
      /Asha and Kabir still need to wind.*\n.*until 10 AM/,
    );
    expect(reminder(two, 3, desk("closed", "closed", "open"), "")).toMatch(/6 PM/);
  });
  it("open WhatsApp for real Indian numbers only", () => {
    for (const p of ["9000000001", "+91 90000 00001", "090000-00001", "919000000001"])
      expect(whatsApp(p, "hi there"), p).toBe("https://wa.me/919000000001?text=hi%20there");
    for (const p of ["", null, "12345", "0442345678", "1234567890"])
      expect(whatsApp(p, "hi"), String(p)).toBeNull();
  });
});

it("exports one row per student", () => {
  const rows = attendanceRows({
    startsAt: "",
    deadlineAt: "",
    days: ["closed", "open", "early"],
    teams: [
      team({
        members: [
          member("Asha", [{ late: true }]),
          member("Kabir", [{ excused: true, reason: "Fever", line: null }]),
        ],
      }),
    ],
  });
  expect(rows[1].slice(3)).toEqual([
    "Asha",
    "asha@licet.ac.in",
    "1st Year CSE-A",
    "Yes",
    "Late: Built it",
    "Not yet",
    "Later",
  ]);
  expect(rows[2].slice(7)).toEqual(["Excused: Fever", "Not yet", "Later"]);
});

it("reads and writes India time whatever the admin's own time zone", () => {
  expect(toIndiaField("2026-12-31T12:30:00Z")).toBe("2026-12-31T18:00");
  expect(fromIndiaField("2026-12-31T18:00")).toBe("2026-12-31T12:30:00.000Z");
});
