import { expect, type Page, test } from "@playwright/test";

/**
 * Signs in as somebody the preview made up. Those people are removed before launch, and from then on the tests that need
 * them are skipped, so they can never touch real teams.
 */
export async function signInToPreview(page: Page, who = "student") {
  const answer = await page.request.post("/auth/demo", { form: { who } });
  test.skip(answer.status() === 404, "The preview accounts are gone. See Before launch in README.");
  expect(answer.url(), `signing in as the preview ${who}`).not.toContain("/sign-in");
}
