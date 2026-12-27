import { describe, expect, it } from "vitest";
import { parseCsv, toCsv } from "./csv";
import { normalizeEmail, teamsFromForm } from "./form";

const HEAD = [
  "Timestamp",
  "Team Name",
  "Team Leader ",
  "Team Leader Email (College email)",
  "Team Leader WhatsApp Number",
  "Team Leader Year & Section",
  ...[2, 3, 4].flatMap((n) => [
    `Team Member ${n}`,
    `Team Member ${n} Email  (College email)`,
    `Team Member ${n} Year & Section`,
  ]),
  "Preferred Track",
  "Do you need mentor support?",
  "Queries If any",
];
const row = (over: Record<string, string> = {}) => {
  const base: Record<string, string> = {
    "Team Name": "Null Pointers",
    "Team Leader ": "Asha Raman",
    "Team Leader Email (College email)": "  Asha.R@LICET.ac.in ",
    "Team Leader WhatsApp Number": "90000 00001",
    "Team Leader Year & Section": "2nd Year CSE-A",
    "Team Member 2": "Kabir Shah",
    "Team Member 2 Email  (College email)": "kabir@licet.ac.in",
    "Team Member 2 Year & Section": "1st Year CSE-B",
    "Preferred Track": "Student Innovation",
    "Do you need mentor support?": "Yes",
  };
  return HEAD.map((h) => over[h] ?? base[h] ?? "");
};
const read = (...rows: string[][]) => teamsFromForm(toCsv([HEAD, ...rows]));

describe("CSV", () => {
  it("reads quotes, commas, line breaks and a byte order mark", () => {
    expect(parseCsv('\uFEFFa,"b ""x"", y"\r\n"line 1\nline 2",\r\n')).toEqual([
      ["a", 'b "x", y'],
      ["line 1\nline 2", ""],
    ]);
  });
  it("stops a spreadsheet from running a cell as a formula", () => {
    for (const cell of ["=1+1", "+91 90000", "-2", "@SUM(A1)", "\t=1"])
      expect(toCsv([[cell]])).toMatch(/^"?'/);
    expect(toCsv([["Null, Pointers", 'say "hi"']])).toBe('"Null, Pointers","say ""hi"""\r\n');
  });
});

describe("reading the registration form", () => {
  it("tidies addresses", () =>
    expect(normalizeEmail("  Asha.R@LICET.ac.in ")).toBe("asha.r@licet.ac.in"));
  it("builds a team and skips the empty third and fourth places", () => {
    const { teams, problems } = read(row());
    expect(problems).toEqual([]);
    expect(teams).toEqual([
      {
        name: "Null Pointers",
        track: "Student Innovation",
        phone: "90000 00001",
        mentor: true,
        query: "",
        members: [
          { name: "Asha Raman", email: "asha.r@licet.ac.in", section: "2nd Year CSE-A" },
          { name: "Kabir Shah", email: "kabir@licet.ac.in", section: "1st Year CSE-B" },
        ],
      },
    ]);
  });
  it("reports the same student in two teams and keeps the first", () => {
    const { teams, problems } = read(
      row(),
      row({ "Team Name": "Copycats", "Team Leader Email (College email)": "z@licet.ac.in" }),
    );
    expect(teams.map((t) => t.name)).toEqual(["Null Pointers"]);
    expect(problems).toEqual([
      { row: 3, team: "Copycats", message: "kabir@licet.ac.in is already in Null Pointers" },
    ]);
  });
  it("takes the newest row when a leader sent the form twice", () => {
    const { teams, problems } = read(row(), row({ "Team Name": "Null Pointers v2" }));
    expect(teams.map((t) => t.name)).toEqual(["Null Pointers v2"]);
    expect(problems).toEqual([
      { row: 2, team: "Null Pointers", message: "Sent again in row 3, which is used instead" },
    ]);
  });
  it("reports an address that cannot be right and a member with half their details", () => {
    expect(
      read(row({ "Team Member 2 Email  (College email)": "kabir at licet" })).problems[0].message,
    ).toBe("Member 2 has no working email address: kabir at licet");
    expect(read(row({ "Team Member 3": "Meena" })).problems[0].message).toBe(
      "Member 3 has a name but no email address",
    );
    expect(
      read(row({ "Team Member 2 Email  (College email)": "asha.r@licet.ac.in" })).problems[0]
        .message,
    ).toBe("asha.r@licet.ac.in is written twice in this team");
  });
  it("places an unknown track under Student Innovation and says so, and refuses a missing one", () => {
    const own = read(row({ "Preferred Track": "Robots" }));
    expect(own.teams[0].track).toBe("Student Innovation");
    expect(own.problems[0].message).toBe(
      'Track "Robots" is not on the list, placed under Student Innovation',
    );
    const none = read(row({ "Preferred Track": "" }));
    expect(none.teams).toEqual([]);
    expect(none.problems[0].message).toBe("No track chosen");
  });
  it("reads cells copied straight out of the sheet", () => {
    const { teams, problems } = teamsFromForm(
      [HEAD, row({ "Queries If any": '"Can we use React, or Vue?\nBoth?"' })]
        .map((r) => r.join("\t"))
        .join("\n"),
    );
    expect(problems).toEqual([]);
    expect(teams[0]).toMatchObject({
      name: "Null Pointers",
      query: "Can we use React, or Vue? Both?",
    });
  });
  it("says so when the file is something else", () => {
    expect(() => teamsFromForm("a,b\r\n1,2")).toThrow(/Team Name/);
    expect(() => teamsFromForm("")).toThrow(/Team Name/);
  });
});
