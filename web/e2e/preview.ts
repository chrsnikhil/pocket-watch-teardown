import { expect, type Page } from "@playwright/test";

/** Signs in as somebody the preview made up. They exist only in the database that "pnpm preview" starts on this computer. */
export async function signInToPreview(page: Page, who = "student") {
  const answer = await page.request.post("/auth/demo", { form: { who } });
  expect(answer.status(), `signing in as the preview ${who}`).toBe(200);
  expect(answer.url(), `signing in as the preview ${who}`).not.toContain("/sign-in");
}
