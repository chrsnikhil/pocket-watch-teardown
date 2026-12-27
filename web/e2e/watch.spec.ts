import { expect, type Page, test } from "@playwright/test";

const stage = (page: Page) => page.getByTestId("watch");
const live = (page: Page) =>
  expect(stage(page)).toHaveAttribute("data-state", "live", { timeout: 30_000 });
const jumpTo = (page: Page, chapter: string) =>
  page.evaluate((name) => {
    const box = document.querySelector(`[data-chapter=${name}]`)!.getBoundingClientRect();
    scrollTo({ top: box.top + scrollY + box.height / 2 - innerHeight / 2, behavior: "instant" });
  }, chapter);

test("the watch comes apart, and every part returns to its seat", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await live(page);
  await jumpTo(page, "tracks");
  await expect
    .poll(() => page.evaluate(() => window.__watch!.displacement()), { timeout: 8000 })
    .toBeGreaterThan(10);
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await expect
    .poll(() => page.evaluate(() => window.__watch!.displacement()), { timeout: 8000 })
    .toBeLessThan(1e-3);
  expect(errors).toEqual([]);
});

test("a watch nobody winds stops, and winding starts it again", async ({ page }) => {
  await page.goto("/");
  await live(page);
  await jumpTo(page, "wind");
  const button = page.getByRole("button", { name: "It stopped. Wind it" });
  await expect(button).toBeVisible({ timeout: 20_000 });
  await button.click();
  await expect(page.getByRole("button", { name: "Wind it", exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__watch!.wind), { timeout: 5000 }).toBe(1);
  expect(await page.evaluate(() => window.__watch!.running)).toBe(true);
});

test("losing the graphics card leaves the picture and a working page", async ({ page }) => {
  await page.goto("/");
  await live(page);
  await page.evaluate(() =>
    document
      .querySelector("canvas")!
      .getContext("webgl2")!
      .getExtension("WEBGL_lose_context")!
      .loseContext(),
  );
  await expect(stage(page)).toHaveAttribute("data-state", "still");
  await expect(page.getByRole("link", { name: "Register now" }).first()).toBeVisible();
});

test("a hidden tab draws nothing", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as Window & { drawn?: number };
    const ask = requestAnimationFrame.bind(window);
    w.drawn = 0;
    window.requestAnimationFrame = (f) =>
      ask((t) => {
        w.drawn!++;
        f(t);
      });
  });
  await page.goto("/");
  await live(page);
  const during = () =>
    page.evaluate(async () => {
      const w = window as Window & { drawn?: number };
      const a = w.drawn!;
      await new Promise((r) => setTimeout(r, 600));
      return w.drawn! - a;
    });
  expect(await during()).toBeGreaterThan(5);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(100);
  expect(await during()).toBeLessThanOrEqual(1);
});

test("reduced motion gets the still picture", async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  await page.goto("/");
  await expect(stage(page)).toHaveAttribute("data-state", "still");
});
