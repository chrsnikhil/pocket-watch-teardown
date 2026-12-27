import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { signInToPreview } from "./preview";

/** The card of the preview's made-up student. */
const open = async (page: Page) => {
  await signInToPreview(page);
  await page.goto("/me#card");
};
const studio = (page: Page) => page.getByTestId("card-studio");
async function save(page: Page, button: string) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: button }).click(),
  ]);
  const png = await readFile(await file.path());
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  return {
    name: file.suggestedFilename(),
    width: png.readUInt32BE(16),
    height: png.readUInt32BE(20),
    bytes: png.length,
  };
}

test("the card downloads at every size", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);
  const post = await save(page, "Download card");
  expect(post).toMatchObject({ name: "web-works-asha-raman.png", width: 1080, height: 1350 });
  expect(post.bytes).toBeLessThan(5_000_000);
  expect(await save(page, "Print size")).toMatchObject({ width: 2160, height: 2700 });
  expect(await save(page, "Team picture")).toMatchObject({
    name: "web-works-null-pointers-team.png",
    width: 2160,
    height: 1080,
  });
  expect(errors).toEqual([]);
});

test("a tap turns the card over, and a drag does not", async ({ page }) => {
  await open(page);
  await expect(studio(page)).toHaveAttribute("data-state", "live", { timeout: 20_000 });
  const card = studio(page).getByRole("img");
  await card.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  const box = (await card.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 90, y - 30, { steps: 6 });
  await page.mouse.up();
  await expect(card).toHaveAccessibleName(/^ID card for Asha Raman/);
  await page.waitForTimeout(2500);
  await page.mouse.click(x, y);
  await expect(card).toHaveAccessibleName(/^Team side of the card/);
});

test("the card works without 3D", async ({ browser }) => {
  const page = await (
    await browser.newContext({ reducedMotion: "reduce", acceptDownloads: true })
  ).newPage();
  await open(page);
  await expect(studio(page)).toHaveAttribute("data-state", "still");
  await page.getByRole("button", { name: "Show team side" }).click();
  await expect(studio(page).getByRole("img")).toHaveAccessibleName(/^Team side/);
  expect((await save(page, "Download card")).width).toBe(1080);
});
