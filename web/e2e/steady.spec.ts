import { expect, type Page, test } from "@playwright/test";
import { DEMO } from "../supabase/local/people";
import { signInToPreview } from "./preview";

/** A page that is open must stay open, with everything typed in it, whatever happens to the line or the database. */
const question = (page: Page) => page.getByLabel("What are you stuck on?");
const WORDS = "Half of a question, not sent yet";
const comeBack = (page: Page) =>
  page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

const halfWritten = async (page: Page) => {
  await signInToPreview(page);
  await page.goto("/me");
  await question(page).fill(WORDS);
  await page.waitForTimeout(5_500); // the page looks again at most every five seconds
};

test("losing the connection changes nothing on the page", async ({ page, context }) => {
  await halfWritten(page);
  await context.setOffline(true);
  await comeBack(page);
  await page.waitForTimeout(2_000);
  await expect(question(page)).toHaveValue(WORDS);
  await context.setOffline(false);
  await expect(page).toHaveURL(/\/me$/);
});

test("a database that does not answer changes nothing on the page", async ({ page }) => {
  await halfWritten(page);
  await page.route("**/rest/v1/**", (route) => route.fulfill({ status: 503, body: "{}" }));
  await comeBack(page);
  await page.waitForTimeout(2_000);
  await expect(question(page)).toHaveValue(WORDS);
  await expect(page.getByText("This page did not open")).toHaveCount(0);
});

test("a page with no news asks the database, and leaves the site's own server alone", async ({
  page,
}) => {
  await halfWritten(page);
  const asked: string[] = [];
  page.on("request", (r) => asked.push(new URL(r.url()).pathname));
  await comeBack(page);
  await expect.poll(() => asked).toContain("/rest/v1/rpc/my_desk");
  await page.waitForTimeout(1_000);
  expect(asked).not.toContain("/me");
});

test("when too many people sign in at once, the page waits in line and then goes on by itself", async ({
  page,
}) => {
  let refused = 0;
  await page.route("**/auth/v1/token?grant_type=password", (route) =>
    refused++ < 2
      ? route.fulfill({ status: 429, json: { code: "over_request_rate_limit", message: "Busy" } })
      : route.continue(),
  );
  await page.goto("/sign-in");
  await page.getByLabel("Team code").fill(DEMO.DEMO_CODE);
  await page.getByRole("button", { name: "Find my team" }).click();
  await page.getByRole("radio", { name: "Asha Raman" }).check();
  await page.getByLabel("Your password").fill(DEMO.DEMO_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Keep this page open, it goes on by itself.")).toBeVisible();
  await expect(page).toHaveURL(/\/me$/, { timeout: 20_000 }); // the team's name is on the sign-in page too
  await expect(question(page)).toBeVisible();
  expect(refused).toBe(3);
});
