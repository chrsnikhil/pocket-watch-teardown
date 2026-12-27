import { expect, type Page, test } from "@playwright/test";

const status = (page: Page) => page.locator("main").getByRole("status");
const write = async (page: Page, line = "Built the login page") => {
  await page.goto("/practice");
  await page.getByLabel("One line about it").fill(line);
};

test("the button winds the watch and checks in", async ({ page }) => {
  await write(page);
  await page.getByRole("button", { name: "Wind it for me" }).click();
  await expect(status(page)).toHaveText("Day 1 is wound.", { timeout: 8000 });
  await expect(page.getByRole("button", { name: "Wind it for me" })).toHaveCount(0);
});

test("swiping the crown does the same, and swiping back does not unwind it", async ({ page }) => {
  await write(page);
  const winder = page.getByTestId("winder");
  await winder.scrollIntoViewIfNeeded();
  const box = (await winder.boundingBox())!;
  const y = box.y + box.height * 0.115;
  const x = box.x + box.width / 2;
  for (let swipe = 0; swipe < 12 && !/wound/.test(await status(page).innerText()); swipe++) {
    await page.mouse.move(x - 60, y);
    await page.mouse.down();
    await page.mouse.move(x + 80, y, { steps: 6 });
    await page.mouse.move(x - 40, y, { steps: 3 });
    await page.mouse.up();
  }
  await expect(status(page)).toHaveText("Day 1 is wound.", { timeout: 4000 });
});

test("a line typed before the page has finished loading is kept", async ({ page }) => {
  let arrive = () => {};
  const slow = new Promise<void>((done) => {
    arrive = done;
  });
  await page.route(/\/_next\/.*\.js/, async (route) => {
    await slow;
    await route.continue();
  });
  await page.goto("/practice", { waitUntil: "commit" });
  await page.getByLabel("One line about it").fill("Typed early");
  await page.getByRole("radio", { name: "Design" }).check();
  arrive();
  await page.getByRole("button", { name: "Wind it for me" }).click();
  await expect(status(page)).toHaveText("Day 1 is wound.", { timeout: 10_000 });
  await expect(page.getByLabel("One line about it")).toHaveValue("Typed early");
  await expect(page.getByRole("radio", { name: "Design" })).toBeChecked();
});

test("an empty line is asked for, not sent", async ({ page }) => {
  await page.goto("/practice");
  await page.getByRole("button", { name: "Wind it for me" }).click();
  await expect(page.getByText("Write one line about your work first.")).toBeVisible();
  await expect(page.getByLabel("One line about it")).toBeFocused();
});

test("offline, the line is kept and can be sent again", async ({ page, context }) => {
  await write(page, "Wrote the README");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Wind it for me" }).click();
  await expect(status(page)).toContainText("Not sent yet", { timeout: 8000 });
  await context.setOffline(false);
  await page.reload();
  await expect(page.getByLabel("One line about it")).toHaveValue("Wrote the README");
  await page.getByRole("button", { name: "Wind it for me" }).click();
  await expect(status(page)).toHaveText("Day 1 is wound.", { timeout: 8000 });
});

test("stuck tells a mentor, and a change is saved without winding again", async ({ page }) => {
  await write(page);
  await page.getByRole("radio", { name: "Stuck" }).check();
  await page.getByRole("button", { name: "Wind it for me" }).click();
  await expect(status(page)).toHaveText("Day 1 is wound. A mentor has been told.", {
    timeout: 8000,
  });
  await page.getByRole("radio", { name: "On track" }).check();
  await page.getByRole("button", { name: "Save change" }).click();
  await expect(status(page)).toHaveText("Day 1 is wound.");
});
