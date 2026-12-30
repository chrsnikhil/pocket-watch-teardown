import type { Database } from "./database";

/** What "Preview on this computer" signs in with. Everybody made up here has the same password. */
export const DEMO = { DEMO_PASSWORD: "made-up people only", DEMO_CODE: "2345ABCD" };
const HOUR = 3_600_000;
const MINUTE = 60_000;

const person = (name: string, section: string) => ({
  name,
  email: `${name === "கவிதா செல்வம்" ? "kavitha" : name.split(" ")[0].toLowerCase()}.demo@example.com`,
  section,
});
const TEAMS = [
  {
    name: "Null Pointers",
    track: "Productivity & Developer Tools",
    phone: "90000 00001",
    mentor: true,
    query: "Can we use Firebase?",
    members: [
      person("Asha Raman", "2nd Year CSE-A"),
      person("Kabir Shah", "2nd Year CSE-A"),
      person("கவிதா செல்வம்", "1st Year CSE-B"),
      person("Venkatanarasimha Rajuvaripeta", "1st Year CSE-B"),
    ],
  },
  {
    name: "Loop Hole",
    track: "HealthTech & Wellness",
    phone: "90000 00002",
    mentor: false,
    members: [
      person("Meena Iyer", "1st Year CSE-A"),
      person("Arun Kumar", "1st Year CSE-A"),
      person("Joel Mathew", "1st Year CSE-B"),
    ],
  },
  {
    name: "Merge Conflict",
    track: "FinTech & Personal Finance",
    phone: "90000 00003",
    mentor: true,
    members: [person("Divya Nair", "2nd Year CSE-B"), person("Rahul Verma", "2nd Year CSE-B")],
  },
  {
    name: "Green Build",
    track: "Sustainability & Green Tech",
    phone: "",
    mentor: false,
    members: [person("Sana Fathima", "1st Year CSE-A"), person("Pranav Raj", "2nd Year CSE-A")],
  },
];
const CHECK_INS = [
  ["kabir", "design", "Drew the dashboard screens in Figma", "on_track"],
  ["kavitha", "research", "Compared three free APIs for the calendar", "on_track"],
  ["meena", "code", "Set up Next.js and the first page", "on_track"],
  ["divya", "code", "Login works with a phone number", "on_track"],
  ["rahul", "slides", "Wrote the problem statement", "on_track"],
] as const;
/** Each question with the minutes it has waited. */
const QUESTIONS = [
  [
    "divya",
    71,
    "The chart library makes our page take ten seconds to open. Is there a lighter one?",
  ],
  ["arun", 26, "CORS error when our page calls the API. We tried adding a header in the browser."],
  ["sana", 24, "How do we put a Vite project on Vercel? The page is blank after deploying."],
  ["meena", 4, "Our MediaQuery works on the laptop but not on a real phone."],
] as const;

/** Four teams, two hours into Day 2, made with the same functions that the sites use. */
export async function fill(db: Database) {
  const start = Date.now() - 26 * HOUR;
  await db.owner("update event_settings set starts_at = $1, deadline_at = $2", [
    new Date(start),
    new Date(start + 57 * HOUR),
  ]);
  for (const [email, name, role] of [
    ["admin.demo@example.com", "Nila Demo", "admin"],
    ["mentor.demo@example.com", "Ravi Demo", "mentor"],
    ["judge.demo@example.com", "Uma Demo", "judge"],
  ]) {
    const [{ code }] = await db.owner("select private.invite($1, $2, $3) as code", [
      email,
      name,
      role,
    ]);
    await db.as("visitor", "select accept_invite($1, $2)", [code, DEMO.DEMO_PASSWORD]);
  }
  await db.owner("update track_briefs set body = $1 where track = $2", [
    "Small shops near the college lose customers because nobody can see what is in stock.\n\nBuild something that helps one real shop. Visit it, and say in your project what you learned there.",
    "FinTech & Personal Finance",
  ]);

  await db.as("service", "select import_teams($1)", [JSON.stringify(TEAMS)]);
  await db.owner(
    "update team_contacts set code = $1 where team_id = (select id from teams where number = 1)",
    [DEMO.DEMO_CODE],
  );
  for (const { id, code } of await db.owner(
    "select m.id, k.code from team_members m join team_contacts k on k.team_id = m.team_id",
  ))
    await db.as("visitor", "select join_team($1, $2, $3)", [code, id, DEMO.DEMO_PASSWORD]);

  const email = (name: string) => `${name}.demo@example.com`;
  await db.setClock(new Date(start + 5 * HOUR));
  for (const [name, work, line, mood] of CHECK_INS)
    await db.as(email(name), "select check_in(1, $1, $2, $3)", [work, line, mood]);
  await db.as(email("divya"), "select save_project($1)", [
    JSON.stringify({
      name: "Shelf Life",
      pitch: "Shows what the shop next to the college has in stock.",
      live_url: "https://shelf-life.example.com",
      repo_url: "https://github.com/example/shelf-life",
    }),
  ]);
  for (const [name, minutes, body] of QUESTIONS) {
    await db.setClock(new Date(Date.now() - minutes * MINUTE));
    await db.as(email(name), "select ask_for_help($1)", [body]);
  }
  await db.setClock();
  await db.as(email("admin"), "insert into announcements (body) values ($1)", [
    "Welcome to Web Works. Link your GitHub repository today, and wind your watch before midnight.",
  ]);
}
