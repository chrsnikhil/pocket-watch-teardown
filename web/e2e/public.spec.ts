import { expect, test } from "@playwright/test";

for (const path of ["/", "/tracks", "/rules", "/practice", "/sign-in"]) {
  test(`${path} is sound`, async ({ page }) => {
    const problems: string[] = [];
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") problems.push(m.text());
    });
    await page.goto(path);
    await expect(page.locator("h1")).toHaveCount(1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
    for (const link of await page.getByRole("link", { name: "Register now" }).all())
      await expect(link).toHaveAttribute("href", "https://forms.gle/NnbXhqFtgcSLcfjJ6");
    expect(problems).toEqual([]);
  });
}

test("the event can be read without JavaScript", async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto("/");
  await expect(page.getByText("Student Innovation")).toBeVisible();
  await expect(page.getByText("₹2,500")).toBeVisible();
});
