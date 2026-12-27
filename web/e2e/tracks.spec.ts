import { expect, type Page, test } from "@playwright/test";

const stage = (page: Page) => page.getByTestId("tracks");
const live = async (page: Page, id = "") => {
  await page.goto(`/tracks${id && `#${id}`}`);
  await expect(stage(page)).toHaveAttribute("data-state", "live", { timeout: 30_000 });
};
const section = (page: Page, name: string) => page.getByRole("region", { name });

test("scrolling and links travel to the right machine", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await live(page);
  expect(await page.evaluate(() => window.__tracks!.place)).toBeLessThan(0.05);
  await page.getByRole("link", { name: "FinTech & Personal Finance" }).click();
  await expect.poll(() => page.evaluate(() => window.__tracks!.place)).toBeCloseTo(3, 1);
  await expect(page.getByRole("heading", { name: /FinTech/ })).toBeInViewport();
  await page.getByRole("heading", { name: "Found yours?" }).scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => window.__tracks!.place)).toBeGreaterThan(6.5);
  expect(errors).toEqual([]);
});

test("the scale is balanced with weights, one after another", async ({ page }) => {
  await live(page, "e-commerce");
  await expect(section(page, "E-Commerce & Local Commerce").getByRole("status")).toHaveText(
    /^1 parcel, .* kg\. The beam is level\.$/,
    { timeout: 20_000 },
  );
  await page.getByRole("button", { name: "Add a parcel" }).click();
  await expect(section(page, "E-Commerce & Local Commerce").getByRole("status")).toHaveText(
    /^2 parcels, .* kg\. The beam is level\.$/,
    { timeout: 20_000 },
  );
});

test("the seeds answer the slider, and the board says what it cannot show", async ({ page }) => {
  await live(page, "sustainability");
  const slider = page.getByRole("slider");
  await slider.fill("136");
  await expect(section(page, "Sustainability & Green Tech").getByRole("status")).toHaveText(
    "136.0 degrees: the seeds line up and leave gaps.",
  );
  await page.getByRole("button", { name: "Back to 137.5°" }).click();
  await expect(slider).toHaveValue("137.5");
  await page.getByLabel("Your words").fill("வணக்கம்");
  await page.getByRole("button", { name: "Show it" }).click();
  await expect(section(page, "Productivity & Developer Tools").getByRole("status")).toContainText(
    "only English letters",
  );
});

test("without 3D every track still has its picture and its words", async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  await page.goto("/tracks");
  await expect(stage(page)).toHaveAttribute("data-state", "still");
  for (const picture of await page.locator("section img").all()) {
    await picture.scrollIntoViewIfNeeded();
    await expect
      .poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBe(900);
  }
  await expect(page.getByRole("button", { name: "Add a parcel" })).toHaveCount(0); // no controls for machines that are not there
});

test("losing the graphics card brings the pictures back", async ({ page }) => {
  await live(page);
  await page.evaluate(() =>
    document
      .querySelector("canvas")!
      .getContext("webgl2")!
      .getExtension("WEBGL_lose_context")!
      .loseContext(),
  );
  await expect(stage(page)).toHaveAttribute("data-state", "still");
  await expect(page.locator("section img").first()).toHaveCSS("opacity", "1");
});
