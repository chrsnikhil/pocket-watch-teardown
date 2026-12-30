import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { checkInState } from "@/modules/event/clock";
import { DAYS, EVENT } from "@/modules/event/config";
import { textProblem } from "@/modules/submissions/project";
import { type Database, openDatabase } from "../local/database";

const ASHA = "asha@licet.ac.in";
const KABIR = "kabir@licet.ac.in";
const MEENA = "meena@licet.ac.in";
const ARUN = "arun@licet.ac.in";
const ADMIN = "admin@licet.ac.in";
const MENTOR = "mentor@licet.ac.in";
const STRANGER = "stranger@licet.ac.in";
const PASSWORD = "clockwork-29";
const person = (email: string, name: string) => ({ email, name, section: "1st Year CSE-A" });
const nulls = {
  name: "Null Pointers",
  track: "Student Innovation",
  phone: "9000000001",
  mentor: true,
  query: "",
  members: [person(ASHA, "Asha"), person(KABIR, "Kabir")],
};
const loops = {
  name: "Loop Hole",
  track: "HealthTech & Wellness",
  phone: "9000000002",
  mentor: false,
  query: "",
  members: [person(MEENA, "Meena"), person(ARUN, "Arun")],
};
const DAY1 = "2026-12-29T12:00:00+05:30";

let db: Database;
beforeAll(async () => {
  db = await openDatabase();
});
afterAll(() => db.close());
beforeEach(async () => {
  await db.owner(
    "truncate scores, audit_log, announcements, help_requests, check_ins, submissions, projects, team_contacts, team_members, teams, staff_roles, private.staff_invites, storage.objects, auth.users restart identity cascade",
  );
  await db.owner("update event_settings set starts_at = $1, deadline_at = $2", [
    EVENT.start,
    EVENT.deadline,
  ]);
  await db.owner("update track_briefs set body = 'Solve ' || track");
  await db.staff(ADMIN, "admin");
  await db.staff(MENTOR, "mentor");
  await db.owner(
    'insert into auth.users (email, email_confirmed_at, raw_app_meta_data) values ($1, now(), \'{"web_works":"student"}\')',
    [STRANGER],
  ); // an account whose place is gone
  await db.as("service", "select import_teams($1)", [JSON.stringify([nulls, loops])]);
  await db.setClock(DAY1);
  for (const e of [ASHA, KABIR, MEENA]) await join(e);
});

const codeOf = async (email: string) =>
  (
    await db.owner(
      "select k.code from team_contacts k join team_members m on m.team_id = k.team_id where m.email = $1",
      [email],
    )
  )[0].code as string;
const memberId = async (email: string) =>
  (await db.owner("select id from team_members where email = $1", [email]))[0].id as string;
const teamId = async (email: string) =>
  (await db.owner("select team_id from team_members where email = $1", [email]))[0]
    .team_id as string;
const join = async (email: string, code?: string, password = PASSWORD) =>
  db.as("visitor", "select join_team($1, $2, $3)", [
    code ?? (await codeOf(email)),
    await memberId(email),
    password,
  ]);
const windIn = (who: string, day = 1, line = "Built the login page", mood = "on_track") =>
  db.as(who, "select * from check_in($1, 'code', $2, $3)", [day, line, mood]);
const count = async (who: string, table: string) =>
  (await db.as(who, `select * from ${table}`)).length;

describe("who can read what", () => {
  it("shows a visitor nothing about people", async () => {
    for (const t of [
      "teams",
      "team_members",
      "team_contacts",
      "check_ins",
      "help_requests",
      "help_messages",
      "team_mentors",
      "staff_roles",
      "audit_log",
      "projects",
      "submissions",
      "track_briefs",
      "scores",
    ])
      await expect(db.as("visitor", `select * from ${t}`), t).rejects.toThrow(/permission denied/);
  });
  it("shows a student their own team only", async () => {
    await windIn(MEENA);
    expect((await db.as(ASHA, "select name from teams")).map((r) => r.name)).toEqual([
      "Null Pointers",
    ]);
    expect(
      (await db.as(ASHA, "select email from team_members order by position")).map((r) => r.email),
    ).toEqual([ASHA, KABIR]);
    expect(await count(ASHA, "check_ins")).toBe(0);
    expect(await count(ASHA, "team_contacts")).toBe(0);
    expect(await count(ASHA, "audit_log")).toBe(0);
  });
  it("shows an account without a place no team at all", async () => {
    for (const t of ["teams", "team_members", "check_ins", "projects", "track_briefs"])
      expect(await count(STRANGER, t), t).toBe(0);
  });
  it("gives an organiser's rights only to an invited, confirmed account", async () => {
    await db.owner(
      'update auth.users set raw_app_meta_data = \'{"web_works":"student"}\' where email = $1',
      [ADMIN],
    );
    expect(await count(ADMIN, "teams")).toBe(0);
    await db.owner(
      'update auth.users set raw_app_meta_data = \'{"web_works":"staff"}\', email_confirmed_at = null where email = $1',
      [ADMIN],
    );
    expect(await count(ADMIN, "teams")).toBe(0);
  });
  it("lets mentors read teams and check-ins but not phone numbers", async () => {
    expect(await count(MENTOR, "teams")).toBe(2);
    expect(await count(MENTOR, "team_contacts")).toBe(0);
    expect(await count(ADMIN, "team_contacts")).toBe(2);
  });
});

describe("what a student cannot do", () => {
  const TABLES = [
    "teams",
    "team_members",
    "team_contacts",
    "check_ins",
    "staff_roles",
    "event_settings",
    "announcements",
    "projects",
    "submissions",
    "track_briefs",
    "private.staff_invites",
  ];
  const everything = () =>
    db.owner(
      `select ${TABLES.map((t, i) => `(select jsonb_agg(x) from ${t} x) t${i}`).join(", ")}`,
    );
  it.each([
    [
      "write a check-in directly",
      "insert into check_ins (member_id, team_id, day, work, line, mood) select id, team_id, 1, 'code', 'x', 'on_track' from team_members limit 1",
    ],
    ["change a check-in directly", "update check_ins set late = not late, line = 'changed'"],
    ["rename a team", "update teams set name = 'Winners'"],
    ["change a member's email", "update team_members set email = 'me@evil.example'"],
    [
      "become an admin",
      "insert into staff_roles (email, role) values ('asha@licet.ac.in', 'admin')",
    ],
    ["invite an organiser", "select invite_organiser('asha@licet.ac.in', 'Asha', 'admin')"],
    ["give their team more time", "update teams set deadline_at = now() + interval '9 days'"],
    ["write a project directly", "insert into projects (team_id, name) select id, 'X' from teams"],
    ["change what was handed in", "update submissions set version = 9"],
    ["rewrite the problem", "update track_briefs set body = 'Easy'"],
    ["move the deadline", "update event_settings set deadline_at = now() + interval '9 days'"],
    ["post an announcement", "insert into announcements (body) values ('Free prizes')"],
    ["import teams", "select import_teams('[]')"],
  ])("cannot %s", async (_what, sql) => {
    await windIn(ASHA);
    await db.as(ASHA, 'select save_project(\'{"name":"Study Buddy"}\')');
    const before = await everything();
    await db.as(ASHA, sql).catch(() => {});
    expect(await everything()).toEqual(before);
  });
  it("cannot excuse a check-in, even their own", async () => {
    await expect(
      db.as(ASHA, "select excuse_check_in($1, 1, 'I was ill')", [await memberId(ASHA)]),
    ).rejects.toThrow(/not_allowed/);
  });
});

describe("winding the watch", () => {
  it("counts once, however often it is sent, and keeps the first time", async () => {
    const [first] = await windIn(ASHA);
    await db.setClock("2026-12-30T01:00:00+05:30");
    const [second] = await windIn(ASHA, 1, "Built the login page and tests");
    expect(second.id).toBe(first.id);
    expect(second.created_at).toEqual(first.created_at);
    expect(second.late).toBe(false);
    expect(second.line).toBe("Built the login page and tests");
  });
  it("agrees with the website about every opening and closing time", async () => {
    const edges = DAYS.flatMap((d) =>
      [9, 24, 34, 18].map((h) => EVENT.start.getTime() + ((d - 1) * 24 + h - 9) * 3_600_000),
    );
    for (const day of DAYS)
      for (const at of edges.flatMap((e) => [e - 1000, e, e + 1000])) {
        const [row] = await db.owner(
          "select private.day_state($1::int, $2::timestamptz) as state",
          [day, new Date(at)],
        );
        expect(row.state, `day ${day} at ${new Date(at).toISOString()}`).toBe(
          checkInState(day, new Date(at)),
        );
      }
  });
  it("refuses early and closed days, and marks late ones", async () => {
    await expect(windIn(ASHA, 2)).rejects.toThrow(/too_early/);
    await db.setClock("2026-12-30T09:30:00+05:30");
    expect((await windIn(ASHA, 1))[0].late).toBe(true);
    await db.setClock("2026-12-30T10:00:00+05:30");
    await expect(windIn(KABIR, 1)).rejects.toThrow(/closed/);
    await expect(windIn(ASHA, 4)).rejects.toThrow(/bad_input/);
  });
  it("needs a confirmed team member and a real line", async () => {
    await expect(windIn(STRANGER)).rejects.toThrow(/not_in_team/);
    await expect(windIn(ASHA, 1, "   ")).rejects.toThrow(/bad_input/);
    await expect(windIn(ASHA, 1, "x".repeat(121))).rejects.toThrow(/bad_input/);
  });
  it("turns Stuck into one open help request, and withdraws it when unstuck", async () => {
    await windIn(ASHA, 1, "CORS error", "stuck");
    await windIn(ASHA, 1, "CORS error still", "stuck");
    expect(await db.as(MENTOR, "select body, status from help_requests")).toEqual([
      { body: "CORS error still", status: "open" },
    ]);
    await windIn(ASHA, 1, "Fixed it", "on_track");
    const now = async () =>
      (await db.as(MENTOR, "select status, closed_by, waiting_since from help_requests"))[0];
    expect(await now()).toMatchObject({ status: "closed", closed_by: "team" });
    const later = new Date("2026-12-29T18:00:00+05:30");
    await db.setClock(later);
    await windIn(ASHA, 1, "Broken again", "stuck");
    expect(await now()).toEqual({ status: "open", closed_by: null, waiting_since: later });
  });
});

describe("the admin desk", () => {
  it("excuses a missed day with a reason, and records it", async () => {
    await db.setClock("2026-12-30T12:00:00+05:30");
    const arun = await memberId(ARUN);
    await expect(db.as(ADMIN, "select excuse_check_in($1, 1, ' ')", [arun])).rejects.toThrow(
      /bad_input/,
    );
    await db.as(ADMIN, "select excuse_check_in($1, 1, 'Fever, informed by phone')", [arun]);
    expect((await db.as(ADMIN, "select excused, excuse_reason from check_ins"))[0]).toEqual({
      excused: true,
      excuse_reason: "Fever, informed by phone",
    });
    expect(
      await db.as(
        ADMIN,
        "select id from audit_log where action = 'excuse_check_in' and actor = $1",
        [ADMIN],
      ),
    ).toHaveLength(1);
  });
  it("records every change an admin makes", async () => {
    await db.owner("truncate audit_log");
    await db.as(ADMIN, "update team_members set email = 'arun.k@licet.ac.in' where email = $1", [
      ARUN,
    ]);
    await db.as(ADMIN, "update event_settings set deadline_at = deadline_at + interval '1 hour'");
    await db.as(ADMIN, "insert into announcements (body) values ('Lunch break until 2 PM')");
    await db.as(ADMIN, "select invite_organiser('judge@licet.ac.in', 'J', 'judge')");
    await db.as(ADMIN, "update track_briefs set body = 'New' where track = 'Student Innovation'");
    expect(
      (await db.as(ADMIN, "select action from audit_log order by id")).map((r) => r.action),
    ).toEqual([
      "update team_members",
      "update event_settings",
      "insert announcements",
      "insert staff_roles",
      "update track_briefs",
    ]);
  });
  it("keeps a record that nobody can edit", async () => {
    for (const who of [ADMIN, "service"])
      for (const sql of [
        "update audit_log set action = ''",
        "delete from audit_log",
        "truncate audit_log",
      ])
        await expect(db.as(who, sql), `${who}: ${sql}`).rejects.toThrow(/permission denied/);
  });
  it("moves the last check-in with the deadline", async () => {
    await db.setClock("2026-12-31T18:30:00+05:30");
    await expect(windIn(ASHA, 3)).rejects.toThrow(/closed/);
    await db.as(ADMIN, "update event_settings set deadline_at = deadline_at + interval '1 hour'");
    expect((await windIn(ASHA, 3))[0].late).toBe(false);
  });
  it("lets the event page show announcements to anyone", async () => {
    await db.as(ADMIN, "insert into announcements (body) values ('We have started')");
    expect((await db.as("visitor", "select body from announcements"))[0].body).toBe(
      "We have started",
    );
    await expect(db.as("visitor", "select created_by from announcements")).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe("importing teams", () => {
  const load = async (teams: unknown[]) =>
    (await db.as("service", "select import_teams($1) as r", [JSON.stringify(teams)]))[0].r as {
      added: number;
      unchanged: number;
      problems: { team: string; message: string }[];
    };
  it("changes nothing the second time, and never undoes an admin's correction", async () => {
    await db.as(ADMIN, "update teams set name = 'Null Pointers 2' where name = 'Null Pointers'");
    expect(await load([nulls, loops])).toEqual({ added: 0, unchanged: 2, problems: [] });
    expect(await db.owner("select name from teams where name = 'Null Pointers 2'")).toHaveLength(1);
  });
  it("recognises a team after its leader's email was corrected", async () => {
    await db.as(ADMIN, "update team_members set email = 'asha.r@licet.ac.in' where email = $1", [
      ASHA,
    ]);
    expect((await load([nulls])).unchanged).toBe(1);
  });
  it("reports a student who is already in another team, and still adds the rest", async () => {
    const thief = {
      ...nulls,
      name: "Thieves",
      members: [person("t1@licet.ac.in", "T1"), person(KABIR, "Kabir")],
    };
    const fine = {
      ...nulls,
      name: "Fine",
      members: [person("f1@licet.ac.in", "F1"), person("f2@licet.ac.in", "F2")],
    };
    const r = await load([thief, fine]);
    expect(r.added).toBe(1);
    expect(r.problems).toEqual([{ team: "Thieves", message: expect.stringContaining(KABIR) }]);
    expect(await db.owner("select 1 from teams where name = 'Thieves'")).toHaveLength(0);
  });
  it("refuses a team of one and a fifth member", async () => {
    const of = (n: number) => ({
      ...nulls,
      name: `Team of ${n}`,
      members: Array.from({ length: n }, (_, i) => person(`n${n}m${i}@licet.ac.in`, `N${i}`)),
    });
    expect((await load([of(1), of(5)])).problems).toHaveLength(2);
    expect((await load([of(4)])).added).toBe(1);
    const four = (await db.owner("select id from teams where name = 'Team of 4'"))[0].id;
    await expect(
      db.as(
        ADMIN,
        "insert into team_members (team_id, position, name, email, section) values ($1, 4, 'Fifth', 'fifth@licet.ac.in', '')",
        [four],
      ),
    ).rejects.toThrow(/check constraint/);
  });
});

describe("the script that runs before launch", () => {
  const left = async () =>
    (
      await db.owner(
        "select (select count(*)::int from teams) teams, (select count(*)::int from check_ins) check_ins, (select count(*)::int from auth.users) users, (select count(*)::int from audit_log) changes",
      )
    )[0];
  it("refuses to run once real students are here", async () => {
    await windIn(ASHA);
    const before = await left();
    await expect(db.script("before-launch.sql")).rejects.toThrow(/Real students/);
    expect(await left()).toEqual(before);
  });
  it("removes everything made up, keeps real organisers and sets the planned times", async () => {
    await db.owner("update team_members set email = split_part(email, '@', 1) || '@example.com'");
    await db.owner(
      "update auth.users set email = split_part(email, '@', 1) || '@example.com' where email not in ($1, $2)",
      [ADMIN, MENTOR],
    );
    await db.owner("update event_settings set starts_at = '2026-12-26 09:00+05:30'");
    await db.script("before-launch.sql");
    expect(await left()).toEqual({ teams: 0, check_ins: 0, users: 2, changes: 0 });
    expect(await db.owner("select email from staff_roles where role = 'admin'")).toEqual([
      { email: ADMIN },
    ]);
    const [times] = await db.owner("select starts_at, deadline_at from event_settings");
    expect([times.starts_at, times.deadline_at]).toEqual([EVENT.start, EVENT.deadline]);
  });
});

describe("getting in with a team code", () => {
  const open = async (code: string) =>
    (await db.as("visitor", "select open_team($1) as t", [code]))[0].t as {
      number: number;
      name: string;
      members: { id: string; name: string; joined: boolean }[];
    };
  it("shows the team behind a code, however it is typed, and nothing private", async () => {
    const code = await codeOf(ARUN);
    expect(code).toMatch(/^[2-9A-HJKMNP-Z]{8}$/);
    const team = await open(` ${code.slice(0, 4).toLowerCase()} - ${code.slice(4)}`);
    expect(team).toMatchObject({ number: 2, name: "Loop Hole" });
    expect(team.members.map((m) => [m.name, m.joined])).toEqual([
      ["Meena", true],
      ["Arun", false],
    ]);
    expect(JSON.stringify(team)).not.toMatch(/@|9000000/);
    for (const wrong of ["", "ABCDEFGH", code.slice(0, 7)])
      await expect(open(wrong), wrong).rejects.toThrow(/bad_code/);
  });
  it("makes an account that the sign-in service accepts, with a password it can check", async () => {
    await join(ARUN);
    const [u] = await db.owner(
      "select u.*, u.encrypted_password = extensions.crypt($2, u.encrypted_password) as opens, i.provider from auth.users u join auth.identities i on i.user_id = u.id where u.email = $1 || '@students.web-works.invalid'",
      [await memberId(ARUN), PASSWORD],
    );
    expect(u).toMatchObject({
      opens: true,
      provider: "email",
      aud: "authenticated",
      role: "authenticated",
      confirmation_token: "",
      recovery_token: "",
      email_change: "",
      email_change_token_new: "",
    });
    expect(u.email_confirmed_at).toBeTruthy();
    expect((await windIn(ARUN))[0].member_id).toBe(await memberId(ARUN));
  });
  it("gives each place to one person, and only with that team's own code", async () => {
    await expect(join(ASHA, undefined, "another-password")).rejects.toThrow(/taken/);
    await expect(join(ARUN, await codeOf(ASHA))).rejects.toThrow(/bad_code/);
    await expect(join(ARUN, undefined, "short")).rejects.toThrow(/weak_password/);
    await expect(join(ARUN, undefined, "க".repeat(25))).rejects.toThrow(/weak_password/); // 75 bytes, more than can be checked
    expect((await open(await codeOf(ARUN))).members[1].joined).toBe(false);
  });
  it("lets an organiser free a place, which ends the old account and keeps the work", async () => {
    await windIn(ASHA);
    await expect(db.as(KABIR, "select reset_sign_in($1)", [await memberId(ASHA)])).rejects.toThrow(
      /not_allowed/,
    );
    await db.as(ADMIN, "select reset_sign_in($1)", [await memberId(ASHA)]);
    await expect(db.as(ASHA, "select 1")).rejects.toThrow(/No such user/);
    await join(ASHA, undefined, "a-new-password");
    expect(await count(ASHA, "check_ins")).toBe(1);
  });
  it("lets an organiser replace a leaked code without signing anyone out", async () => {
    const old = await codeOf(ARUN);
    await expect(db.as(MENTOR, "select new_team_code($1)", [await teamId(ARUN)])).rejects.toThrow(
      /not_allowed/,
    );
    const [{ code }] = await db.as(ADMIN, "select new_team_code($1) as code", [await teamId(ARUN)]);
    await expect(open(old)).rejects.toThrow(/bad_code/);
    expect((await open(code as string)).name).toBe("Loop Hole");
    expect(await count(MEENA, "teams")).toBe(1);
  });
  it("ends the account when the place is removed", async () => {
    await db.as(ADMIN, "delete from team_members where email = $1", [KABIR]);
    expect(await db.owner("select 1 from auth.users where email like '%.invalid'")).toHaveLength(2);
    await db.as(ADMIN, "delete from teams");
    expect(await db.owner("select 1 from auth.users where email like '%.invalid'")).toHaveLength(0);
  });
  it("numbers teams without gaps in the order they are added", async () => {
    const more = ["A", "B"].map((n) => ({
      ...nulls,
      name: `Team ${n}`,
      members: [person(`${n}1@licet.ac.in`, "One"), person(`${n}2@licet.ac.in`, "Two")],
    }));
    const broken = { ...nulls, name: "Broken", members: [person("x@licet.ac.in", "X")] };
    await db.as(ADMIN, "select import_teams($1)", [JSON.stringify([more[0], broken, more[1]])]);
    expect(
      (await db.owner("select number, name from teams order by number")).map((t) => t.number),
    ).toEqual([1, 2, 3, 4]);
  });
});

describe("accounts", () => {
  it("cannot be made by signing up", async () => {
    for (const meta of [
      "{}",
      '{"provider":"email"}',
      '{"provider":"google"}',
      '{"web_works":"admin"}',
    ])
      await expect(
        db.owner(
          "insert into auth.users (email, raw_app_meta_data) values ('new@licet.ac.in', $1)",
          [meta],
        ),
        meta,
      ).rejects.toThrow(/team code or an invitation/);
  });
  const invite = async (email: string, role = "mentor", who = ADMIN) =>
    (await db.as(who, "select invite_organiser($1, 'Ravi', $2) as code", [email, role]))[0]
      .code as string;
  const accept = async (code: string, password = "a-long-password") =>
    (await db.as("visitor", "select accept_invite($1, $2) as email", [code, password]))[0].email;
  it("for organisers come from an invitation that works once", async () => {
    const code = await invite("Ravi@Licet.ac.in ");
    expect(code).toMatch(/^[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
    await expect(accept(code, "short")).rejects.toThrow(/weak_password/);
    expect(await accept(code.toLowerCase())).toBe("ravi@licet.ac.in");
    await expect(accept(code)).rejects.toThrow(/bad_code/);
    expect((await db.as("ravi@licet.ac.in", "select who_am_i() as me"))[0].me).toEqual({
      email: "ravi@licet.ac.in",
      name: "Ravi",
      roles: ["mentor"],
    });
    expect((await db.as(ASHA, "select who_am_i() as me"))[0].me).toMatchObject({ roles: [] });
  });
  it("for organisers show whose invitation it is before a password is chosen", async () => {
    const open = async (code: string) =>
      (await db.as("visitor", "select open_invite($1) as i", [code]))[0].i;
    const code = await invite("ravi@licet.ac.in");
    const ravi = { email: "ravi@licet.ac.in", name: "Ravi", roles: ["mentor"] };
    expect(await open(code.toLowerCase())).toEqual({ ...ravi, known: false });
    expect(await open(code)).toEqual({ ...ravi, known: false }); // looking does not use it up
    await accept(code);
    await expect(open(code)).rejects.toThrow(/bad_code/);
    const next = await invite("ravi@licet.ac.in");
    expect(await open(next)).toEqual({ ...ravi, known: true });
    await db.owner("update private.staff_invites set created_at = now() - interval '8 days'");
    await expect(open(next)).rejects.toThrow(/bad_code/);
  });
  it("for organisers get a new password, and lose old sessions, with a second invitation", async () => {
    await accept(await invite("ravi@licet.ac.in"));
    await db.owner(
      "insert into auth.sessions (user_id) select id from auth.users where email = 'ravi@licet.ac.in'",
    );
    const [old, fresh] = [await invite("ravi@licet.ac.in"), await invite("ravi@licet.ac.in")];
    await expect(accept(old)).rejects.toThrow(/bad_code/);
    await accept(fresh, "another-long-one");
    expect(
      await db.owner(
        "select encrypted_password = extensions.crypt('another-long-one', encrypted_password) as opens from auth.users where email = 'ravi@licet.ac.in'",
      ),
    ).toEqual([{ opens: true }]);
    expect(await db.owner("select 1 from auth.sessions")).toHaveLength(0);
  });
  it("cannot be invited by a mentor or a student, and an old invitation stops working", async () => {
    for (const who of [MENTOR, ASHA])
      await expect(invite("x@y.z", "admin", who)).rejects.toThrow(/not_allowed/);
    const code = await invite("late@licet.ac.in");
    await db.owner("update private.staff_invites set created_at = now() - interval '8 days'");
    await expect(accept(code)).rejects.toThrow(/bad_code/);
    await expect(db.as(ADMIN, "select private.invite('x@y.z', '', 'admin')")).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe("the project", () => {
  const WORDS = {
    name: "Study Buddy",
    pitch: "Finds a study partner",
    problem: "Students study alone",
    live_url: "https://study.vercel.app",
    repo_url: "https://github.com/asha/study-buddy",
  };
  const save = (who: string, p: object) =>
    db.as(who, "select * from save_project($1)", [JSON.stringify(p)]);
  const submit = async (who: string) => (await db.as(who, "select * from submit_project()"))[0];
  const file = (team: string, kind: string, n = 1) =>
    `${team}/${kind}/00000000-0000-4000-8000-00000000000${n}.${kind === "zip" ? "zip" : "pdf"}`;
  const store = (who: string, path: string, size = 1000) =>
    db.as(
      who,
      "insert into storage.objects (bucket_id, name, metadata) values ('projects', $1, $2)",
      [path, JSON.stringify({ size })],
    );
  const complete = async (who = ASHA) => {
    const team = await teamId(who);
    for (const kind of ["slides", "zip"]) {
      await store(who, file(team, kind));
      await save(who, { [kind]: { path: file(team, kind), name: `our ${kind}`, size: 1 } });
    }
    return save(who, WORDS);
  };
  it("lets teammates fill in different parts without undoing each other", async () => {
    await save(ASHA, { name: "Study Buddy" });
    await save(KABIR, { pitch: " Finds a study partner " });
    expect((await db.as(ASHA, "select name, pitch from projects"))[0]).toEqual({
      name: "Study Buddy",
      pitch: "Finds a study partner",
    });
    expect(await count(MEENA, "projects")).toBe(0);
    expect(await count(MENTOR, "projects")).toBe(1);
  });
  it("takes only real links and fields that exist", async () => {
    for (const p of [
      { live_url: "javascript:alert(1)" },
      { live_url: 'https://a.b"><script>' },
      { repo_url: "https://github.com/asha" },
      { repo_url: "https://evil.example/github.com/a/b" },
      { name: "x".repeat(81) },
    ])
      await expect(save(ASHA, p), JSON.stringify(p)).rejects.toThrow(/check constraint/);
    await expect(save(ASHA, { team_id: await teamId(MEENA) })).rejects.toThrow(/bad_input/);
    await save(ASHA, { repo_url: "https://gitlab.com/asha/study-buddy/", live_url: "" });
  });
  it("is handed in only when complete, and every version stays as it was", async () => {
    await save(ASHA, WORDS);
    await expect(submit(ASHA)).rejects.toThrow(/incomplete/);
    await complete();
    await db.owner("update projects set slides = null");
    await expect(submit(ASHA)).rejects.toThrow(/incomplete/);
    await save(ASHA, { slides: { path: file(await teamId(ASHA), "slides"), name: "our slides" } });
    await save(ASHA, { zip: null }); // the code link is enough
    expect(await submit(ASHA)).toMatchObject({
      version: 1,
      by_name: "Asha",
      project: { name: "Study Buddy", slides: { name: "our slides", size: 1000 } },
    });
    await save(KABIR, { name: "Study Buddy 2" });
    expect(await submit(KABIR)).toMatchObject({ version: 2, by_name: "Kabir" });
    expect(
      (
        await db.as(
          ASHA,
          "select version, project ->> 'name' as name from submissions order by version",
        )
      ).map((r) => r.name),
    ).toEqual(["Study Buddy", "Study Buddy 2"]);
    expect(await count(MEENA, "submissions")).toBe(0);
  });
  it("opens at the start, closes at the deadline, and stays open for a team given more time", async () => {
    await complete();
    await db.setClock("2026-12-29T08:59:59+05:30");
    await expect(save(ASHA, { name: "Early" })).rejects.toThrow(/too_early/);
    await db.setClock("2026-12-31T17:59:59+05:30");
    await submit(ASHA);
    await db.setClock("2026-12-31T18:00:00+05:30");
    await expect(submit(ASHA)).rejects.toThrow(/closed/);
    await expect(save(ASHA, { name: "Late" })).rejects.toThrow(/closed/);
    await db.as(
      ADMIN,
      "update teams set deadline_at = '2026-12-31 20:00+05:30', deadline_reason = 'Power cut' where name = 'Null Pointers'",
    );
    expect(await submit(ASHA)).toMatchObject({ version: 2 });
    await expect(save(MEENA, { name: "Late" })).rejects.toThrow(/closed/);
    await db.setClock("2026-12-31T20:00:00+05:30");
    await expect(submit(ASHA)).rejects.toThrow(/closed/);
  });
  it("gives a team more time only with a reason, which is kept in the record", async () => {
    await expect(
      db.as(
        ADMIN,
        "update teams set deadline_at = '2026-12-31 20:00+05:30', deadline_reason = ' ' where name = 'Null Pointers'",
      ),
    ).rejects.toThrow(/deadline_has_reason/);
    await db.as(
      ADMIN,
      "update teams set deadline_at = '2026-12-31 20:00+05:30', deadline_reason = 'Power cut' where name = 'Null Pointers'",
    );
    expect(
      (
        await db.as(
          ADMIN,
          "select detail -> 'after' ->> 'deadline_reason' as why from audit_log order by id desc limit 1",
        )
      )[0].why,
    ).toBe("Power cut");
  });
  it("agrees with the website about every link", async () => {
    const links = {
      live_url: [
        "https://a.vercel.app/x?y=1#z",
        "http://a.b",
        "https://vercel",
        "ftp://a.b",
        "https://a b.c",
      ],
      repo_url: [
        "https://github.com/a/b",
        "https://gitlab.com/a-b/c.d/",
        "https://github.com/a",
        "https://github.com/a/b/c",
        "https://gist.github.com/a/b",
      ],
      video_url: ["https://youtu.be/abc"],
    };
    for (const [key, values] of Object.entries(links))
      for (const v of values) {
        const accepted = await save(ASHA, { [key]: v }).then(
          () => true,
          () => false,
        );
        expect(accepted, v).toBe(!textProblem(key as "live_url", v));
      }
  });
  it("keeps files inside the team that sent them", async () => {
    const mine = await teamId(ASHA);
    const theirs = await teamId(MEENA);
    await store(MEENA, file(theirs, "zip"));
    await expect(store(ASHA, file(theirs, "slides"))).rejects.toThrow(/row-level security/);
    await expect(store("visitor", file(mine, "slides"))).rejects.toThrow(/row-level security/);
    for (const bad of [
      `${mine}/zip/../../x.zip`,
      `${mine}/zip/run.exe`,
      `${mine}/other/00000000-0000-4000-8000-000000000001.zip`,
    ])
      await expect(store(ASHA, bad), bad).rejects.toThrow(/row-level security/);
    await expect(save(ASHA, { zip: { path: file(theirs, "zip") } })).rejects.toThrow(/bad_file/);
    await expect(save(ASHA, { zip: { path: file(mine, "zip") } })).rejects.toThrow(/bad_file/);
    const seen = async (who: string) =>
      (await db.as(who, "select name from storage.objects")).length;
    expect([await seen(ASHA), await seen(MEENA), await seen(MENTOR), await seen(STRANGER)]).toEqual(
      [0, 1, 1, 0],
    );
    await db.setClock("2026-12-31T18:00:00+05:30");
    await expect(store(ASHA, file(mine, "zip"))).rejects.toThrow(/row-level security/);
  });
  it("refuses slides over 5 MB and a team that fills the shared space", async () => {
    const team = await teamId(ASHA);
    await store(ASHA, file(team, "slides"), 5242881);
    await expect(save(ASHA, { slides: { path: file(team, "slides") } })).rejects.toThrow(
      /bad_file/,
    );
    for (let n = 0; n < 9; n++) await store(ASHA, file(team, "zip", n));
    await expect(store(ASHA, file(team, "zip", 9))).rejects.toThrow(/row-level security/);
  });
  it("lets a team remove a replaced file, but never one that is handed in", async () => {
    const team = await teamId(ASHA);
    await complete();
    await submit(ASHA);
    await store(ASHA, file(team, "zip", 2));
    await save(ASHA, { zip: { path: file(team, "zip", 2), name: "v2" } });
    const remove = (n: number) =>
      db.as(ASHA, "delete from storage.objects where name = $1 returning 1", [
        file(team, "zip", n),
      ]);
    expect([await remove(1), await remove(2)].map((r) => r.length)).toEqual([0, 0]);
    await submit(ASHA);
    expect((await remove(1)).length).toBe(1);
  });
  it("lets an organiser correct and hand in for a team at any time, on the record", async () => {
    await complete();
    await db.setClock("2027-01-01T10:00:00+05:30");
    const team = await teamId(ASHA);
    for (const who of [KABIR, MENTOR])
      await expect(db.as(who, "select admin_save_project($1, '{}')", [team])).rejects.toThrow(
        /not_allowed/,
      );
    await db.as(
      ADMIN,
      'select admin_save_project($1, \'{"live_url":"https://fixed.vercel.app"}\')',
      [team],
    );
    expect((await db.as(ADMIN, "select * from admin_submit_project($1)", [team]))[0]).toMatchObject(
      { version: 1, by_name: "an organiser", project: { live_url: "https://fixed.vercel.app" } },
    );
    expect(
      await db.owner("select 1 from audit_log where action in ('save_project', 'submit_project')"),
    ).toHaveLength(2);
  });
});

describe("the problem", () => {
  const read = async (who: string) =>
    (await db.as(who, "select body from track_briefs order by track")).map((r) => r.body);
  it("is shown to a team when the event starts, for its own track only", async () => {
    await db.setClock("2026-12-29T08:59:00+05:30");
    expect(await read(ASHA)).toEqual([]);
    expect((await read(ADMIN)).length).toBe(7);
    await db.setClock(DAY1);
    expect(await read(ASHA)).toEqual(["Solve Student Innovation"]);
  });
});

describe("help from mentors", () => {
  const RAVI = "ravi@licet.ac.in";
  interface Desk {
    questions: {
      id: string;
      team: string;
      status: string;
      body: string;
      mine: boolean;
      mentor: string | null;
      closedBy: string | null;
      messages: { mentor: boolean; by: string; body: string }[];
    }[];
    teams: { name: string; phone: string | null; asked: boolean; mentor: string | null }[];
    briefs: Record<string, string>;
  }
  const desk = async (who: string) => (await db.as(who, "select mentor_desk() as d"))[0].d as Desk;
  const phoneOf = async (who: string, team: string) =>
    (await desk(who)).teams.find((t) => t.name === team)?.phone ?? null;
  const ask = (who: string, body = "Our login page shows a CORS error") =>
    db.as(who, "select ask_for_help($1)", [body]);
  const claim = (who: string, id: string) => db.as(who, "select claim_help($1)", [id]);
  const say = (who: string, id: string, body: string) =>
    db.as(who, "select say_in_help($1, $2)", [id, body]);
  const finish = (who: string, id: string, body = "") =>
    db.as(who, "select finish_help($1, $2)", [id, body]);
  const askAgain = (who: string, id: string, body = "It still fails") =>
    db.as(who, "select ask_again($1, $2)", [id, body]);
  const lookAfter = async (who: string, team: string, on = true) =>
    db.as(who, "select look_after($1, $2)", [await teamId(team), on]);
  /** One question from Meena's team, taken by the mentor. */
  const taken = async () => {
    await ask(MEENA);
    const [{ id }] = (await desk(MENTOR)).questions;
    await claim(MENTOR, id);
    return id;
  };
  beforeEach(() => db.staff(RAVI, "mentor"));

  it("arrives oldest first, and one mentor takes each question", async () => {
    await ask(MEENA);
    await db.setClock("2026-12-29T13:00:00+05:30");
    await windIn(ASHA, 1, "Stuck on CSS", "stuck");
    const { questions, teams } = await desk(MENTOR);
    expect(questions.map((q) => q.body)).toEqual([
      "Our login page shows a CORS error",
      "Stuck on CSS",
    ]);
    expect(teams.map((t) => t.name)).toEqual(["Null Pointers", "Loop Hole"]);
    await claim(MENTOR, questions[0].id);
    await expect(claim(RAVI, questions[0].id)).rejects.toThrow(/already_taken/);
    expect((await desk(RAVI)).questions[0]).toMatchObject({
      status: "claimed",
      mentor: "Mentor",
      mine: false,
    });
  });
  it("goes back and forth until the mentor finishes it", async () => {
    const id = await taken();
    await say(MENTOR, id, " What does the console say? ");
    await say(MEENA, id, "Blocked by CORS policy");
    await expect(say(MENTOR, id, "   ")).rejects.toThrow(/bad_input/);
    await expect(say(MENTOR, id, "x".repeat(1001))).rejects.toThrow(/bad_input/);
    await finish(MENTOR, id, "Add the header on your API");
    const [question] = (await desk(MENTOR)).questions;
    expect(question).toMatchObject({ status: "closed", closedBy: "mentor", mentor: "Mentor" });
    expect(question.messages.map((m) => [m.mentor, m.by, m.body])).toEqual([
      [true, "Mentor", "What does the console say?"],
      [false, "Meena", "Blocked by CORS policy"],
      [true, "Mentor", "Add the header on your API"],
    ]);
    for (const who of [MENTOR, MEENA])
      await expect(say(who, id, "One more thing")).rejects.toThrow(/finished/);
  });
  it("is written in only by its team, the mentor who took it, and admins", async () => {
    const id = await taken();
    for (const who of [RAVI, ASHA, STRANGER]) {
      await expect(say(who, id, "Hello"), who).rejects.toThrow(/not_allowed/);
      await expect(finish(who, id, "Hello"), who).rejects.toThrow(/not_allowed/);
    }
    await expect(finish(MEENA, id)).rejects.toThrow(/not_allowed/); // a student says "solved" with close_help
    await say(ADMIN, id, "I can call you both");
    expect(await count(MEENA, "help_messages")).toBe(1);
    for (const who of [ASHA, STRANGER]) expect(await count(who, "help_messages"), who).toBe(0);
    for (const who of [MEENA, MENTOR])
      await expect(
        db.as(
          who,
          "insert into help_messages (request_id, from_mentor, by_name, body) values ($1, true, 'Mentor', 'x')",
          [id],
        ),
        who,
      ).rejects.toThrow(/permission denied/);
  });
  it("goes back in the list when the team is still stuck, with all that was said", async () => {
    const id = await taken();
    await expect(askAgain(MEENA, id)).rejects.toThrow(/not_allowed/); // it is not finished yet
    await finish(MENTOR, id, "Try a proxy");
    await expect(askAgain(ASHA, id)).rejects.toThrow(/not_allowed/);
    await db.setClock("2026-12-29T15:00:00+05:30");
    await ask(ASHA);
    await db.setClock("2026-12-29T16:00:00+05:30");
    await askAgain(MEENA, id);
    const { questions } = await desk(RAVI);
    expect(questions.map((q) => [q.status, q.messages.length])).toEqual([
      ["open", 0],
      ["open", 2], // asked first, but its wait starts again
    ]);
    await claim(RAVI, id);
    expect((await desk(RAVI)).questions[1]).toMatchObject({ mine: true, mentor: "Ravi" });
  });
  it("can be given back by the mentor who took it, or taken away by an admin", async () => {
    const id = await taken();
    await expect(db.as(RAVI, "select release_help($1)", [id])).rejects.toThrow(/not_allowed/);
    await db.as(MENTOR, "select release_help($1)", [id]);
    expect((await desk(MENTOR)).questions[0]).toMatchObject({ status: "open", mentor: null });
    await claim(RAVI, id);
    await db.as(ADMIN, "select release_help($1)", [id]);
    expect((await desk(MENTOR)).questions[0].status).toBe("open");
  });
  it("shows a phone number only while helping, or to the mentor who looks after the team", async () => {
    const id = await taken();
    expect(await phoneOf(MENTOR, "Loop Hole")).toBe("9000000002");
    expect(await phoneOf(RAVI, "Loop Hole")).toBeNull();
    await finish(MENTOR, id);
    expect(await phoneOf(MENTOR, "Loop Hole")).toBeNull();
    await lookAfter(RAVI, MEENA);
    expect(await phoneOf(RAVI, "Loop Hole")).toBe("9000000002");
    expect(await phoneOf(MENTOR, "Loop Hole")).toBeNull();
  });
  it("lists teams that asked for a mentor, and gives each to one", async () => {
    expect((await desk(MENTOR)).teams).toMatchObject([
      { name: "Null Pointers", asked: true, mentor: null },
    ]);
    await lookAfter(MENTOR, ASHA);
    await expect(lookAfter(RAVI, ASHA)).rejects.toThrow(/already_taken/);
    await expect(lookAfter(RAVI, ASHA, false)).rejects.toThrow(/not_allowed/);
    await expect(lookAfter(ASHA, ASHA)).rejects.toThrow(/not_allowed/);
    expect((await desk(RAVI)).teams[0]).toMatchObject({ mentor: "Mentor", phone: null });
    expect(await db.as(ASHA, "select name from team_mentors")).toEqual([{ name: "Mentor" }]);
    expect(await db.as(MEENA, "select name from team_mentors")).toEqual([]);
    await lookAfter(ADMIN, ASHA, false);
    await lookAfter(RAVI, ASHA);
    expect((await desk(RAVI)).teams[0].mentor).toBe("Ravi");
  });
  it("never tells students a mentor's email address", async () => {
    await taken();
    await lookAfter(MENTOR, MEENA);
    for (const sql of ["select claimed_by from help_requests", "select email from team_mentors"])
      await expect(db.as(MEENA, sql), sql).rejects.toThrow(/permission denied/);
    const mine = JSON.stringify(await db.as(MEENA, "select my_desk() as d"));
    expect(mine).toContain('"mentor":"Mentor"');
    expect(mine).not.toContain(MENTOR);
  });
  it("leaves no team waiting when a mentor is removed", async () => {
    await taken();
    await lookAfter(MENTOR, ASHA);
    await db.as(ADMIN, "delete from staff_roles where email = $1", [MENTOR]);
    const { questions, teams } = await desk(RAVI);
    expect(questions[0]).toMatchObject({ status: "open", mentor: null });
    expect(teams[0]).toMatchObject({ name: "Null Pointers", mentor: null });
    await expect(desk(MENTOR)).rejects.toThrow(/not_allowed/);
  });
  it("is asked by students, closed by their team, and limited to three at a time", async () => {
    await expect(ask(ASHA, "help")).rejects.toThrow(/bad_input/);
    for (let i = 0; i < 3; i++) await ask(ASHA);
    await expect(ask(KABIR)).rejects.toThrow(/too_many/);
    const id = (await db.as(ASHA, "select id from help_requests limit 1"))[0].id as string;
    await expect(db.as(MEENA, "select close_help($1)", [id])).rejects.toThrow(/bad_input/);
    await db.as(KABIR, "select close_help($1)", [id]);
    await ask(KABIR);
    await expect(askAgain(KABIR, id)).rejects.toThrow(/too_many/);
    for (const who of [ASHA, STRANGER])
      await expect(db.as(who, "select mentor_desk()")).rejects.toThrow(/not_allowed/);
    await expect(ask(STRANGER)).rejects.toThrow(/not_in_team/);
  });
  it("gives mentors the problem each track was given", async () => {
    await db.owner("update track_briefs set body = '' where track <> 'Student Innovation'");
    expect((await desk(MENTOR)).briefs).toEqual({
      "Student Innovation": "Solve Student Innovation",
    });
  });
});

describe("the pages' data", () => {
  type Desk = {
    days: string[];
    deadlineAt: string;
    team: {
      number: number;
      code: string;
      name: string;
      brief: string;
      projectState: string;
      project: unknown;
      submission: unknown;
      help: unknown[];
      members: { name: string; me: boolean; joined: boolean; checkIns: unknown[] }[];
    } | null;
  };
  const desk = async (who: string) => (await db.as(who, "select my_desk() as d"))[0].d as Desk;
  it("gives a student everything about their own team, with their own place marked", async () => {
    await windIn(KABIR);
    await db.as(ASHA, 'select save_project(\'{"name":"Study Buddy"}\')');
    const d = await desk(ASHA);
    expect(d).toMatchObject({
      days: ["open", "early", "early"],
      team: {
        number: 1,
        code: await codeOf(ASHA),
        name: "Null Pointers",
        brief: "Solve Student Innovation",
        projectState: "open",
        project: { name: "Study Buddy" },
        submission: null,
        help: [],
      },
    });
    expect(d.team!.members.map((m) => [m.name, m.me, m.joined, m.checkIns.length])).toEqual([
      ["Asha", true, true, 0],
      ["Kabir", false, true, 1],
    ]);
    expect(JSON.stringify(d)).not.toMatch(/9000000|@/);
  });
  it("shows a team its own deadline, and no team to anyone else", async () => {
    await db.as(
      ADMIN,
      "update teams set deadline_at = '2026-12-31 20:00+05:30', deadline_reason = 'Power cut' where name = 'Null Pointers'",
    );
    expect(new Date((await desk(ASHA)).deadlineAt)).toEqual(new Date("2026-12-31T20:00:00+05:30"));
    for (const who of [STRANGER, ADMIN]) expect((await desk(who)).team).toBeNull();
  });
  it("gives the admin desk everything, and nobody else anything", async () => {
    await windIn(ASHA);
    const d = (await db.as(ADMIN, "select admin_desk() as d"))[0].d as {
      teams: {
        number: number;
        name: string;
        phone: string;
        code: string;
        submissions: unknown[];
        members: { email: string; checkIns: unknown[] }[];
      }[];
    };
    expect(d.teams.map((t) => [t.number, t.name, t.phone, t.members.length])).toEqual([
      [1, "Null Pointers", "9000000001", 2],
      [2, "Loop Hole", "9000000002", 2],
    ]);
    expect(d.teams[0]).toMatchObject({ code: await codeOf(ASHA), submissions: [] });
    expect(d.teams[0].members[0].checkIns).toHaveLength(1);
    for (const who of [ASHA, MENTOR, STRANGER])
      await expect(db.as(who, "select admin_desk()")).rejects.toThrow(/not_allowed/);
  });
});

describe("the card", () => {
  it("saves a chosen face for yourself only, and refuses anything else", async () => {
    await db.as(
      ASHA,
      'select set_card_look(\'{"eyes":"wink","mouth":"moon","numerals":"baton"}\')',
    );
    expect(await db.as(ASHA, "select look from team_members order by position")).toEqual([
      { look: { eyes: "wink", mouth: "moon", numerals: "baton" } },
      { look: {} },
    ]);
    await expect(
      db.as(ASHA, 'select set_card_look(\'{"eyes":"laser","mouth":"moon","numerals":"baton"}\')'),
    ).rejects.toThrow(/bad_input/);
    await expect(db.as(ASHA, "select set_card_look('null')")).rejects.toThrow(/bad_input/);
  });
});

it("every public table has row-level security, and every privileged function pins its search path", async () => {
  expect(
    await db.owner(
      "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity",
    ),
  ).toEqual([]);
  expect(
    await db.owner(
      "select proname from pg_proc where pronamespace in ('public'::regnamespace, 'private'::regnamespace) and not coalesce(proconfig::text like '%search_path=%', false)",
    ),
  ).toEqual([]);
  expect(
    await db.owner(
      "select proname from pg_proc p where pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute') order by 1",
    ),
  ).toEqual(
    ["accept_invite", "join_team", "open_invite", "open_team"].map((proname) => ({ proname })),
  );
});

describe("judging", () => {
  const JUDGE = "judge@licet.ac.in";
  const OTHER = "other@licet.ac.in";
  const MARKS = { product: 25, idea: 20, code: 15, design: 10, presentation: 5 };
  const desk = async (who: string) =>
    (await db.as(who, "select judge_desk() as d"))[0].d as {
      canScore: boolean;
      all: number;
      judges: { name: string }[] | null;
      teams: { name: string; submission: { version: number }; scores: { judge: string }[] }[];
    };
  const score = async (who: string, marks: object = MARKS, version = 1, team = ASHA) =>
    db.as(who, "select save_score($1, $2, $3, $4)", [
      await teamId(team),
      version,
      JSON.stringify(marks),
      " Works well ",
    ]);
  const handIn = async (version = 1) =>
    db.owner(
      `insert into submissions (team_id, version, by_name, project) values ($1, $2, 'Asha', '{"name":"Study Buddy"}')`,
      [await teamId(ASHA), version],
    );
  beforeEach(async () => {
    await db.staff(JUDGE, "judge");
    await db.staff(OTHER, "judge");
    await windIn(ASHA);
    await handIn();
  });

  it("shows a judge what was handed in, and nothing private", async () => {
    const seen = await desk(JUDGE);
    expect(seen).toMatchObject({ canScore: true, all: 2, judges: null });
    expect(seen.teams.map((t) => t.name)).toEqual(["Null Pointers"]);
    expect(seen.teams[0]).toMatchObject({
      members: ["Asha", "Kabir"],
      brief: "Solve Student Innovation",
      checkIns: [{ day: 1, by: "Asha", line: "Built the login page" }],
    });
    const text = JSON.stringify(seen);
    for (const secret of [ASHA, KABIR, "9000000001", await codeOf(ASHA)])
      expect(text).not.toContain(secret);
  });
  it("gives a judge no other power", async () => {
    for (const t of ["teams", "team_members", "team_contacts", "check_ins", "projects"])
      expect(await count(JUDGE, t), t).toBe(0);
    expect(await count(JUDGE, "audit_log")).toBe(0);
    for (const sql of [
      "select admin_desk()",
      "select mentor_desk()",
      "select invite_organiser('friend@licet.ac.in', 'Friend', 'admin')",
      `select admin_submit_project('${await teamId(ASHA)}')`,
    ])
      await expect(db.as(JUDGE, sql), sql).rejects.toThrow(/not_allowed/);
    await db.as(JUDGE, "delete from teams").catch(() => {});
    expect(await db.owner("select 1 from teams")).toHaveLength(2);
  });
  it("keeps judging from students, mentors and visitors", async () => {
    for (const who of [ASHA, MENTOR, STRANGER, "visitor"]) {
      await expect(desk(who), who).rejects.toThrow(/not_allowed|permission denied/);
      await expect(score(who), who).rejects.toThrow(/not_allowed|permission denied/);
    }
    await expect(score(ADMIN)).rejects.toThrow(/not_allowed/); // an admin who judges is invited as a judge too
    await score(JUDGE);
    for (const who of [ASHA, MENTOR, OTHER]) expect(await count(who, "scores"), who).toBe(0);
    await expect(db.as(JUDGE, "update scores set product = 30")).rejects.toThrow(/denied/);
  });
  it("keeps one set of marks a judge, and shows others' marks to admins only", async () => {
    await score(JUDGE);
    await score(JUDGE, { ...MARKS, idea: 25 });
    await score(OTHER);
    expect((await desk(JUDGE)).teams[0].scores).toMatchObject([
      { judge: JUDGE, mine: true, version: 1, note: "Works well", marks: { ...MARKS, idea: 25 } },
    ]);
    const all = await desk(ADMIN);
    expect(all.canScore).toBe(false);
    expect(all.judges?.map((j) => j.name)).toEqual(["Judge", "Other"]);
    expect(all.teams[0].scores.map((s) => s.judge)).toEqual([JUDGE, OTHER]);
    await db.as(ADMIN, "delete from staff_roles where email = $1", [OTHER]);
    expect((await desk(ADMIN)).teams[0].scores.map((s) => s.judge)).toEqual([JUDGE]);
  });
  it("agrees with the website about the highest marks, and wants all of them", async () => {
    const highest = Object.fromEntries(EVENT.scoring.map((s) => [s.key, s.points]));
    await score(JUDGE, highest);
    for (const { key, points } of EVENT.scoring) {
      for (const wrong of [points + 1, -1])
        await expect(score(JUDGE, { ...highest, [key]: wrong }), key).rejects.toThrow(/check/);
      await expect(score(JUDGE, { ...highest, [key]: null }), key).rejects.toThrow(/null value/);
    }
  });
  it("takes marks only for a version that was handed in, and shows the newest", async () => {
    await expect(score(JUDGE, MARKS, 2)).rejects.toThrow(/not_handed_in/);
    await expect(score(JUDGE, MARKS, 1, MEENA)).rejects.toThrow(/not_handed_in/);
    await score(JUDGE);
    await handIn(2);
    expect((await desk(JUDGE)).teams[0]).toMatchObject({
      submission: { version: 2 },
      scores: [{ version: 1 }],
    });
  });
  it("opens project files to a judge, but lets them change none", async () => {
    const path = `${await teamId(ASHA)}/slides/00000000-0000-4000-8000-000000000001.pdf`;
    await db.owner("insert into storage.objects (bucket_id, name) values ('projects', $1)", [path]);
    expect(await count(JUDGE, "storage.objects")).toBe(1);
    await db.as(JUDGE, "delete from storage.objects").catch(() => {});
    expect(await db.owner("select 1 from storage.objects")).toHaveLength(1);
  });
});
