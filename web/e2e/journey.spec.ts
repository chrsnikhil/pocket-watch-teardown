import { readFile } from "node:fs/promises";
import { type Browser, expect, type Page, test, type TestInfo } from "@playwright/test";
import { DESK, SITE } from "../playwright.config";
import { signInToPreview } from "./preview";
import { zip } from "./zip";

/**
 * The whole event with one made-up team, across both sites and the database of "pnpm preview". It removes what it made, so
 * it can run again.
 */
test.describe.configure({ mode: "serial" });

const TEAM = "Browser Test Team";
const TRACK = "Student Innovation";
const LINE = "Wrote the browser tests";
const MENTOR = "browser.mentor@example.com";
const JUDGE = "browser.judge@example.com";
const PASSWORDS = {
  one: "first wheel 41",
  two: "second wheel 42",
  mentor: "a mentor's long phrase",
  judge: "a judge's long phrase",
};
const people = {} as Record<"admin" | "mentor" | "judge" | "one" | "two", Page>;
let code = "";
let invitation = "";
let times = { start: "", deadline: "" };

async function device(browser: Browser, { project }: TestInfo, baseURL: string): Promise<Page> {
  const { viewport, userAgent, isMobile, hasTouch, deviceScaleFactor } = project.use;
  const context = await browser.newContext({
    viewport,
    userAgent,
    isMobile,
    hasTouch,
    deviceScaleFactor,
    baseURL,
  });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  return context.newPage();
}
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());
const row = (page: Page) =>
  page
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: TEAM }) })
    .first();
const openTeam = async (page: Page, path = "/") => {
  await page.goto(path);
  await row(page).getByRole("button", { expanded: false }).first().click();
  return row(page);
};
const student = (page: Page, name: string) =>
  row(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name }) });
/** Looks at an open page again until the news is there, which saves waiting for its next minute. */
const arrives = (page: Page, words: string) =>
  expect(async () => {
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(page.getByText(words)).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 25_000 });
/** Waits for the answer to this very save. The record of changes may still show an earlier one. */
async function saveTimes(admin: Page) {
  const saved = admin.waitForResponse(
    (r) => r.url().includes("/event_settings") && r.request().method() === "PATCH",
  );
  await admin.getByRole("button", { name: "Save times" }).click();
  expect((await saved).ok(), "the database took the new times").toBe(true);
}
async function removeOldTeam(admin: Page) {
  await admin.goto("/");
  await expect(admin.getByRole("heading", { name: "Teams" })).toBeVisible();
  if (!(await admin.getByRole("button", { name: `${TEAM} WW-` }).count())) return;
  const team = await openTeam(admin);
  await team.getByRole("button", { name: "Remove this team" }).click();
  await team.getByRole("button", { name: `Remove ${TEAM}` }).click();
  await expect(admin.getByRole("button", { name: `${TEAM} WW-` })).toHaveCount(0);
}

test.beforeAll(async ({ browser }, info) => {
  for (const who of ["one", "two"] as const) people[who] = await device(browser, info, SITE);
  for (const who of ["admin", "mentor", "judge"] as const)
    people[who] = await device(browser, info, DESK);
  await signInToPreview(people.admin, "admin");
});
test.afterAll(async () => {
  for (const page of Object.values(people)) await page.context().close();
});

test("an organiser sets the times", async () => {
  const { admin } = people;
  const at = (hours: number) =>
    new Date(Date.now() + (hours + 5.5) * 3_600_000).toISOString().slice(0, 16);
  await admin.goto("/event");
  const start = admin.getByLabel("Start");
  const deadline = admin.getByLabel("Deadline");
  const save = admin.getByRole("button", { name: "Save times" });
  times = { start: await start.inputValue(), deadline: await deadline.inputValue() };
  await deadline.fill(at(-2));
  await start.fill(at(-1));
  await save.click();
  await expect(admin.getByText("The deadline has to be after the start.")).toBeVisible();
  await deadline.fill(at(56));
  await saveTimes(admin);
  await expect(
    admin.getByRole("listitem").filter({ hasText: "Changed event times" }).first(),
  ).toContainText("admin.demo@example.com");
});

test("an organiser adds teams from the form's answers, and doing it twice changes nothing", async () => {
  const { admin } = people;
  await removeOldTeam(admin);
  const who = ["Team Leader", "Team Member 2", "Team Member 3", "Team Member 4"].flatMap((p) => [
    p,
    `${p} Email (College email)`,
    `${p} Year & Section`,
  ]);
  const head = [
    "Timestamp",
    "Team Name",
    ...who,
    "Team Leader WhatsApp Number",
    "Preferred Track",
    "Do you need mentor support?",
    "Queries If any",
  ];
  const line = (name: string, ...members: string[]) => [
    "1",
    name,
    ...members.flatMap((m) => [
      m,
      `browser.${m.toLowerCase().replace(" ", ".")}@example.com`,
      "1st Year CSE-A",
    ]),
    ...Array(12 - members.length * 3).fill(""),
    "90000 00009",
    TRACK,
    "Yes",
    "",
  ];
  const sheet = [head, line(TEAM, "One Test", "Two Test"), line("Half a Team", "Solo Person")];
  await admin.goto("/add");
  await admin.getByLabel("Choose a file").setInputFiles({
    name: "responses.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(sheet.map((r) => r.map((c) => `"${c}"`).join(",")).join("\r\n")),
  });
  await expect(admin.getByRole("heading", { name: "1 teams, 2 students" })).toBeVisible();
  await expect(admin.getByText("Row 3, Half a Team: Member 2 is missing")).toBeVisible();
  await admin.getByRole("button", { name: "Add these teams" }).click();
  await expect(admin.getByRole("heading", { name: "1 added, 0 already here" })).toBeVisible();

  await admin.evaluate(
    (text) => navigator.clipboard.writeText(text),
    sheet.map((r) => r.join("\t")).join("\n"),
  ); // the other way: copied in Google Sheets
  await admin.getByLabel("Paste the sheet").focus();
  await admin.keyboard.press("ControlOrMeta+V");
  await admin.getByRole("button", { name: "Add these teams" }).click();
  await expect(admin.getByRole("heading", { name: "0 added, 1 already here" })).toBeVisible();
  await admin
    .getByLabel("Choose a file")
    .setInputFiles({ name: "wrong.csv", mimeType: "text/csv", buffer: Buffer.from("a,b\n1,2") });
  await expect(admin.getByText(/does not look like the registration sheet/)).toBeVisible();
});

test("a team gets its code, and each member takes a place with a password of their own", async () => {
  const { admin, one, two } = people;
  const team = await openTeam(admin);
  await team.getByRole("button", { name: "Copy the message" }).click();
  await expect(team.getByText(/^sent /)).toBeVisible();
  const message = await clipboard(admin);
  const link = /http\S+\/sign-in#(\S+)/.exec(message)!;
  code = link[1];
  expect(message).toContain(TEAM);
  expect(link[0].startsWith(SITE)).toBe(true);

  await one.goto(link[0]); // the leader taps the link
  await expect(one.getByRole("heading", { name: TEAM })).toBeVisible();
  expect(one.url()).toBe(`${SITE}/sign-in`); // and the code is gone from the address
  await one.getByRole("radio", { name: /^One Test/ }).check();
  await one.getByLabel("Choose a password").fill(code);
  await one.getByRole("button", { name: "Take my place" }).click();
  await expect(
    one.getByText("Your whole team knows the team code.", { exact: false }),
  ).toBeVisible();
  await one.getByLabel("Choose a password").fill(PASSWORDS.one);
  await one.getByRole("button", { name: "Take my place" }).click();
  await expect(one.getByRole("heading", { name: TEAM })).toBeVisible();
  await expect(one).toHaveURL(`${SITE}/me#card`);

  await two.goto("/sign-in");
  const field = two.getByLabel("Team code"); // a teammate types it
  await field.fill("AAAA-2222");
  await two.getByRole("button", { name: "Find my team" }).click();
  await expect(two.getByRole("status").filter({ hasText: /\S/ })).toBeVisible();
  await expect(field).toBeVisible();
  await field.fill(code.toLowerCase());
  await two.getByRole("button", { name: "Find my team" }).click();
  await two.getByRole("radio", { name: "One Test", exact: true }).check(); // a taken place asks for its password
  await two.getByLabel("Your password").fill("a wrong guess");
  await two.getByRole("button", { name: "Sign in" }).click();
  await expect(two.getByText("That password is not right.")).toBeVisible();
  await two.getByRole("radio", { name: /^Two Test/ }).check();
  await two.getByLabel("Choose a password").fill(PASSWORDS.two);
  await two.getByRole("button", { name: "Take my place" }).click();
  await expect(two).toHaveURL(`${SITE}/me#card`);
});

test("signing out closes the page, and the password opens it again", async () => {
  const { two } = people;
  await two.goto("/me");
  await two.getByRole("button", { name: "Sign out" }).click();
  await expect(two).toHaveURL(`${SITE}/`);
  await two.goto("/me");
  await expect(two).toHaveURL(/\/sign-in$/);
  await expect(two.getByLabel("Team code")).toHaveValue(""); // the next person at a shared computer sees nothing of this team
  await two.getByLabel("Team code").fill(code);
  await two.getByRole("button", { name: "Find my team" }).click();
  await two.getByRole("radio", { name: "Two Test" }).check();
  await two.getByLabel("Your password").fill(PASSWORDS.two);
  await two.getByRole("button", { name: "Sign in" }).click();
  await expect(two).toHaveURL(`${SITE}/me`);
  await expect(two.getByRole("heading", { name: TEAM })).toBeVisible();
});

test("a check-in survives a lost connection, and the organisers' desk follows by itself", async () => {
  const { admin, one } = people;
  await admin.goto("/");
  await expect(admin.getByText("Updates by itself.")).toBeVisible({ timeout: 15_000 });
  await expect(row(admin).getByRole("img", { name: "One Test: Not yet" })).toBeVisible();
  await one.goto("/me");
  await one.context().setOffline(true);
  await one.getByLabel("One line about it").fill(LINE);
  await one.getByRole("button", { name: "Wind it for me" }).click();
  await expect(one.getByText(/Not sent yet/)).toBeVisible({ timeout: 12_000 });
  await one.context().setOffline(false);
  await one.getByRole("button", { name: "Try again" }).click();
  await expect(one.getByText("Day 1 is wound.")).toBeVisible();
  await expect(row(admin).getByRole("img", { name: "One Test: Wound" })).toBeVisible({
    timeout: 15_000,
  });
  await one.reload();
  await expect(one.getByText("Day 1 is wound.")).toBeVisible();
  await expect(one.getByLabel("One line about it")).toHaveValue(LINE);
});

test("a team fills in its project, sends the files and hands in", async () => {
  test.setTimeout(75_000);
  const { admin, one, two } = people;
  const file = (name: string) =>
    one.getByRole("region", { name: "Your project" }).getByRole("button", { name, exact: true });
  const saved = one.getByTestId("draft-status");
  await one.goto("/me#project");
  await one.getByRole("button", { name: "Hand in the project" }).click();
  await expect(one.getByText(/^Still needed: project name/)).toBeVisible();
  await one.getByLabel("Project name").fill("Canteen Queue");
  await one
    .getByLabel("In one line")
    .fill("Shows how long the canteen queue is before you walk there.");
  await one
    .getByLabel("The problem you solve")
    .fill("Students lose half of their break in a queue they could not see.");
  await one.getByLabel("Live link").fill("localhost:3000");
  await one.getByLabel("Code link").click();
  await expect(one.getByLabel("Live link")).toHaveAttribute("aria-invalid", "true");
  await one.getByLabel("Live link").fill("canteen-queue.example.com");
  await one.getByLabel("Code link").fill("https://github.com/example/canteen-queue.git");
  await one.getByLabel("Project name").click();
  await expect(saved).toHaveText("All changes saved.");

  await file("Slides").setInputFiles({
    name: "slides.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n%%EOF\n"),
  });
  await expect(one.getByText("slides.pdf")).toBeVisible();
  await expect(one.getByText("6 of 6")).toBeVisible(); // a ZIP is welcome, not needed
  await file("Project ZIP").setInputFiles({
    name: "code.zip",
    mimeType: "application/zip",
    buffer: zip("index.html", "node_modules/a.js"),
  });
  await expect(one.getByText(/This ZIP holds node_modules/)).toBeVisible();
  await file("Project ZIP").setInputFiles({
    name: "code.zip",
    mimeType: "application/zip",
    buffer: zip("index.html", "README.md"),
  });
  await expect(one.getByText("code.zip")).toBeVisible();
  await one.getByRole("button", { name: "Hand in the project" }).click();
  await expect(one.getByText("Version 1 is in.")).toBeVisible();

  await arrives(two, "Version 1 is in."); // a teammate, whose page was open all along, improves it
  await expect(two.getByLabel("Live link")).toHaveValue("https://canteen-queue.example.com");
  await expect(two.getByLabel("Code link")).toHaveValue("https://github.com/example/canteen-queue");
  await two.getByLabel("In one line").fill("Shows the canteen queue before you walk there.");
  await two.getByRole("button", { name: "Hand in again" }).click();
  await expect(two.getByText("Version 2 is in.")).toBeVisible();

  const team = await openTeam(admin, "/projects");
  const saving = admin.waitForEvent("download");
  await team
    .getByRole("button", { name: /slides\.pdf/ })
    .first()
    .click();
  expect((await readFile(await (await saving).path())).subarray(0, 5).toString()).toBe("%PDF-");
});

test("an invited judge scores the project, and hears of a newer version", async () => {
  test.setTimeout(75_000);
  const { admin, judge, two } = people;
  await admin.goto("/event");
  await admin.getByLabel("Name", { exact: true }).fill("Browser Judge");
  await admin.getByLabel("Email", { exact: true }).fill(JUDGE);
  await admin.getByRole("radio", { name: "Judge" }).check();
  await admin.getByRole("button", { name: "Make an invitation" }).click();
  await admin.getByRole("button", { name: "Copy the message" }).click();
  await expect(admin.getByRole("button", { name: "Copied" })).toBeVisible();
  await judge.goto(/http\S+\/invite#\S+/.exec(await clipboard(admin))![0]);
  await expect(judge.getByRole("heading", { name: "Welcome, Browser Judge" })).toBeVisible();
  await judge.getByLabel("Choose a password").fill(PASSWORDS.judge);
  await judge.getByRole("button", { name: "Open the desk" }).click();
  await expect(judge).toHaveURL(`${DESK}/judging`);
  for (const path of ["/", "/projects", "/help", "/add", "/event"]) {
    await judge.goto(path);
    await expect(judge, path).toHaveURL(`${DESK}/judging`);
  }

  await judge.getByRole("button", { name: /^Canteen Queue/ }).click();
  await expect(judge.getByRole("link", { name: /github\.com\/example/ })).toBeVisible();
  const saving = judge.waitForEvent("download");
  await judge.getByRole("button", { name: /slides\.pdf/ }).click();
  expect((await readFile(await (await saving).path())).subarray(0, 5).toString()).toBe("%PDF-");
  await judge.getByText("Daily check-ins").click();
  await expect(judge.getByText(LINE)).toBeVisible();
  for (const [name, mark] of [
    ["Working product", "31"],
    ["Idea and usefulness", "20"],
    ["Code and steady progress", "15"],
    ["Design", "10"],
    ["Presentation", "7"],
  ])
    await judge.getByLabel(name).fill(mark);
  await judge.getByRole("button", { name: "Save the marks" }).click();
  await expect(
    judge.getByText("Working product: write a whole number from 0 to 30."),
  ).toBeVisible();
  await judge.getByLabel("Working product").fill("25");
  await judge.getByLabel("Note for the organisers").fill("Try it on a phone");
  await judge.getByRole("button", { name: "Save the marks" }).click();
  await expect(judge.getByRole("button", { name: "Saved" })).toBeDisabled();
  await expect(judge.getByText("Results")).toHaveCount(0);

  await admin.goto("/judging");
  const line = admin.getByRole("row", { name: new RegExp(TEAM) });
  await expect(line.getByRole("cell", { name: "77" })).toHaveCount(2); // the average, and this judge's own total
  await admin.getByRole("button", { name: /^Canteen Queue/ }).click();
  await expect(admin.getByText("Note by Browser Judge:")).toBeVisible();
  await expect(admin.getByRole("button", { name: "Save the marks" })).toHaveCount(0);

  await two.goto("/me#project");
  await two.getByLabel("In one line").fill("Shows the canteen queue, minute by minute.");
  await two.getByRole("button", { name: "Hand in again" }).click();
  await expect(two.getByText("Version 3 is in.")).toBeVisible();
  await judge.reload();
  await expect(judge.getByText("New version, look again")).toBeVisible();
  await judge.getByRole("button", { name: /^Canteen Queue/ }).click();
  await expect(judge.getByLabel("Working product")).toHaveValue("25");
  await judge.getByRole("button", { name: "Save the marks" }).click();
  await expect(judge.getByText("77 of 100").first()).toBeVisible();
  await expect(judge.getByText("New version, look again")).toHaveCount(0);
});

test("a new mentor joins by invitation, and a used link leads people in", async () => {
  const { admin, mentor } = people;
  await admin.goto("/event");
  await admin.getByLabel("Name", { exact: true }).fill("Browser Mentor");
  await admin.getByLabel("Email", { exact: true }).fill(MENTOR);
  await admin.getByRole("button", { name: "Make an invitation" }).click();
  await admin.getByRole("button", { name: "Copy the message" }).click();
  await expect(admin.getByRole("button", { name: "Copied" })).toBeVisible();
  invitation = /http\S+\/invite#\S+/.exec(await clipboard(admin))![0];
  await mentor.goto(invitation);
  await expect(mentor.getByRole("heading", { name: "Welcome, Browser Mentor" })).toBeVisible();
  await expect(mentor.getByLabel("You will sign in with")).toHaveValue(MENTOR);
  await mentor.getByLabel("Choose a password").fill(PASSWORDS.mentor);
  await mentor.getByRole("button", { name: "Open the desk" }).click();
  await expect(mentor).toHaveURL(`${DESK}/help`); // a mentor sees the questions, and nothing else
  for (const path of ["/", "/projects", "/add", "/event"]) {
    await mentor.goto(path);
    await expect(mentor, path).toHaveURL(`${DESK}/help`);
    await expect(mentor.getByRole("heading", { name: "Help" })).toBeVisible();
  }
  await mentor.goto(invitation);
  await expect(mentor.getByText(/This invitation has been used/)).toBeVisible();
  await expect(mentor.getByText("You are already signed in as Browser Mentor.")).toBeVisible();
  await mentor.getByRole("link", { name: "Open the desk" }).click();
  await expect(mentor).toHaveURL(`${DESK}/help`);
});

test("a mentor and a team talk until the question is solved, with both pages open", async () => {
  test.setTimeout(75_000);
  const { mentor, one } = people;
  const question = `The queue counter shows minus one (${Date.now()})`;
  await one.goto("/me#help");
  await one.getByLabel("What are you stuck on?").fill(question);
  await one.getByRole("button", { name: "Ask a mentor" }).click();
  const mine = one.getByRole("listitem").filter({ hasText: question });
  await expect(mine.getByText("Waiting for a mentor")).toBeVisible();

  const asked = mentor.getByRole("listitem").filter({ hasText: question }).first();
  await expect(asked).toBeVisible(); // nobody has loaded this page again
  await expect(
    mentor.getByRole("link", { name: new RegExp(`${TEAM}, waiting just now`) }),
  ).toBeVisible();
  await expect(asked.getByRole("link", { name: /^Call/ })).toHaveCount(0);
  await asked.getByRole("button", { name: "I will help" }).click();
  await expect(mentor.getByRole("heading", { name: "You are helping" })).toBeVisible();
  await expect(asked).toBeFocused();
  await expect(asked.getByRole("link", { name: /^Call/ })).toBeVisible();
  await expect(mine.getByText("Browser Mentor is helping you")).toBeVisible();

  await asked
    .getByLabel("Write to the team")
    .fill("Start at zero. See https://developer.mozilla.org/en-US/docs/Web/JavaScript");
  await asked.getByRole("button", { name: "Send", exact: true }).click();
  await expect(mine.getByRole("link", { name: /developer\.mozilla\.org/ })).toBeVisible();
  await expect(asked.getByLabel("Write to the team")).toHaveValue("");
  await mine.getByLabel("Write to Browser Mentor").fill("Now it shows two at the start");
  await mine.getByRole("button", { name: "Send", exact: true }).click();
  await expect(asked.getByText("They wrote back")).toBeVisible();
  await expect(asked.getByText("Now it shows two at the start")).toBeVisible();
  await asked.getByLabel("Write to the team").fill("Then two people are really waiting.");
  await asked.getByRole("button", { name: "Send and finish" }).click();
  await expect(mentor.getByRole("heading", { name: "You are helping" })).toHaveCount(0);
  await expect(mine.getByText("Finished by Browser Mentor")).toBeVisible();

  await mine.getByRole("button", { name: "Still stuck? Ask again" }).click();
  await mine.getByLabel("What still does not work?").fill("It is minus one again");
  await mine.getByRole("button", { name: "Ask again" }).click();
  await expect(asked.getByText(/You helped before, and the team is still stuck/)).toBeVisible();
  await mine.getByRole("button", { name: "We solved it" }).click();
  await expect(asked).toHaveCount(0);
  await mentor.getByRole("radio", { name: /^Finished/ }).check();
  await expect(asked.getByText("Solved by the team")).toBeVisible();
});

test("a mentor looks after a team that asked for one", async () => {
  const { mentor, one } = people;
  await mentor.goto("/help");
  const team = mentor
    .getByRole("listitem")
    .filter({ has: mentor.getByRole("heading", { name: TEAM }) });
  await team.getByRole("button", { name: `Look after ${TEAM}` }).click();
  await expect(team.getByText("Yours", { exact: true })).toBeVisible();
  await expect(team.getByRole("link", { name: /^Call/ })).toBeVisible();
  await one.goto("/me");
  await expect(one.getByText(/Browser Mentor looks after your team/)).toBeVisible();
  await team.getByRole("button", { name: `Stop looking after ${TEAM}` }).click();
  await expect(team.getByRole("button", { name: `Look after ${TEAM}` })).toBeVisible();
  await expect(team.getByRole("link", { name: /^Call/ })).toHaveCount(0);
});

test("an organiser gives more time, excuses a student and frees a place", async () => {
  test.setTimeout(75_000);
  const { admin, one, two } = people;
  await admin.goto("/projects");
  await admin.getByRole("button", { name: /^Canteen Queue/ }).click();
  await admin.getByRole("button", { name: "Give this team more time" }).click();
  await admin.getByLabel("New deadline for this team").fill("2027-01-02T10:30");
  await admin.getByLabel("Reason").fill("Power cut at home");
  await admin.getByRole("button", { name: "Give more time" }).click();
  await expect(admin.getByText(/More time until Sat 2 Jan, 10:30 AM/)).toBeVisible();
  await two.goto("/me");
  await expect(two.getByText(/until Sat 2 Jan, 10:30 AM/).first()).toBeVisible();

  await openTeam(admin);
  const place = student(admin, "Two Test");
  await place.getByRole("button", { name: "Excuse for Day 1" }).click();
  await place.getByRole("button", { name: "Excuse", exact: true }).click();
  await expect(place.getByText("Write the reason first. It is kept in the record.")).toBeVisible();
  await place.getByLabel(/Why is Two Test excused/).fill("Fever");
  await place.getByRole("button", { name: "Excuse", exact: true }).click();
  await expect(place.getByText("Excused", { exact: true })).toBeVisible();
  await two.goto("/me");
  await expect(
    two.getByText("An organiser has excused you for this day. There is nothing to do."),
  ).toBeVisible();

  const forgot = student(admin, "One Test");
  await forgot.getByRole("button", { name: "Forgot password, or wrong person" }).click();
  await forgot.getByRole("button", { name: "Reset sign-in" }).click();
  await expect(forgot.getByText("not joined yet")).toBeVisible();
  await one.goto("/me");
  await expect(one.getByText("Canteen Queue")).toHaveCount(0);
  await one.getByRole("button", { name: "Open my team again" }).click();
  await one.getByRole("radio", { name: /^One Test/ }).check();
  await expect(one.getByLabel("Choose a password")).toBeVisible();
});

test("search and filters find teams, and the lists download", async () => {
  const { admin } = people;
  await admin.goto("/");
  await admin.getByLabel("Search").fill("browser.one");
  await expect(admin.getByRole("button", { name: `${TEAM} WW-` })).toHaveCount(1);
  await expect(admin.getByRole("button", { name: /^Green Build/ })).toHaveCount(0);
  await admin.getByRole("radio", { name: /^Stuck/ }).check();
  await expect(admin.getByText("No team matches.")).toBeVisible();
  await admin.getByRole("button", { name: "Show all teams" }).click();
  await expect(admin.getByRole("button", { name: /^Green Build/ })).toBeVisible();
  for (const [button, words] of [
    ["Download attendance", [`Wound: ${LINE}`, "Excused: Fever"]],
    ["Download team codes", [code, TEAM]],
  ] as const) {
    const saving = admin.waitForEvent("download");
    await admin.getByRole("button", { name: button }).click();
    const sheet = await readFile(await (await saving).path(), "utf8");
    for (const word of words) expect(sheet).toContain(word);
  }
});

test("news reaches students with links they can tap, and can be withdrawn", async () => {
  const { admin, two } = people;
  const words = `Judging starts at ${Date.now()}`;
  await two.goto("/me");
  await admin.goto("/event");
  await admin
    .getByLabel("Message to every student")
    .fill(`${words}: https://meet.google.com/abc-defg-hij.`);
  await admin.getByRole("button", { name: "Post" }).click();
  const posted = admin
    .getByRole("listitem")
    .filter({ hasText: words })
    .filter({ has: admin.getByRole("button", { name: "Withdraw" }) });
  await expect(posted).toBeVisible();
  await arrives(two, words);
  await expect(two.getByRole("link", { name: "meet.google.com/abc-defg-hij" })).toHaveAttribute(
    "href",
    "https://meet.google.com/abc-defg-hij",
  );
  await posted.getByRole("button", { name: "Withdraw" }).click();
  await expect(posted).toHaveCount(0);
});

test("removing the team, the mentor and the judge removes their files and their way in", async () => {
  const { admin, mentor, judge, two } = people;
  await removeOldTeam(admin);
  await two.goto("/me");
  await expect(two.getByRole("heading", { name: "Your place has changed" })).toBeVisible();
  await admin.goto("/event");
  await admin.getByRole("button", { name: "Remove Browser Mentor as mentor" }).click();
  await expect(admin.getByText(MENTOR)).toHaveCount(0);
  await admin.getByRole("button", { name: "Remove Browser Judge as judge" }).click();
  await expect(admin.getByText(JUDGE)).toHaveCount(0);
  await judge.goto("/judging");
  await expect(judge).toHaveURL(`${DESK}/sign-in`);
  await mentor.goto("/help");
  await expect(mentor).toHaveURL(`${DESK}/sign-in`);
  await mentor.goto(invitation);
  await expect(mentor.getByText(/This invitation has been used/)).toBeVisible();
  await expect(mentor.getByText(/You are already signed in/)).toHaveCount(0);
  await admin.getByLabel("Start").fill(times.start);
  await admin.getByLabel("Deadline").fill(times.deadline);
  await saveTimes(admin);
  await admin.reload();
  await expect(admin.getByLabel("Start")).toHaveValue(times.start);
});
