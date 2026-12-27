import { expect, type Page, test } from "@playwright/test";
import { signInToPreview } from "./preview";

/** The contrast of every visible piece of text against the nearest solid colour behind it, worst first. */
const contrasts = (page: Page) =>
  page.evaluate(() => {
    const paint = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const rgba = (colour: string) => {
      paint.clearRect(0, 0, 1, 1);
      paint.fillStyle = colour;
      paint.fillRect(0, 0, 1, 1);
      return paint.getImageData(0, 0, 1, 1).data;
    };
    const light = ([r, g, b]: ArrayLike<number> & Iterable<number>) => {
      const [x, y, z] = [r, g, b].map((v) =>
        (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
      );
      return 0.2126 * x + 0.7152 * y + 0.0722 * z;
    };
    const found: { text: string; ratio: number }[] = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const text = walk.currentNode.textContent!.trim();
      const el = walk.currentNode.parentElement!;
      if (
        !text ||
        !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ||
        el.closest("script, style, .sr-only, :disabled, [aria-hidden=true]") ||
        !el.getClientRects().length
      )
        continue;
      let back: Element | null = el;
      while (back && rgba(getComputedStyle(back).backgroundColor)[3] < 250)
        back = back.parentElement;
      const a = light(rgba(getComputedStyle(el).color));
      const b = light(rgba(getComputedStyle(back ?? document.documentElement).backgroundColor));
      found.push({
        text: text.slice(0, 40),
        ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
      });
    }
    return found.sort((x, y) => x.ratio - y.ratio);
  });

test("high contrast is remembered, and is there from the first paint", async ({ page }) => {
  await page.goto("/rules");
  const button = page.getByRole("button", { name: "High contrast" });
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "lume");
  await page.route(/\/_next\/.*\.js/, (route) => route.abort()); // before any of the site's code has run
  await page.goto("/practice");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "lume");
});

for (const path of ["/", "/tracks", "/rules", "/practice", "/sign-in", "/me"])
  test(`${path} is easy to read in high contrast`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("web-works-theme", "lume"));
    if (path === "/me") await signInToPreview(page);
    await page.goto(path);
    await expect(page.locator("h1").first()).toBeVisible();
    const worst = (await contrasts(page)).filter((t) => t.ratio < 7);
    expect(worst).toEqual([]);
  });
