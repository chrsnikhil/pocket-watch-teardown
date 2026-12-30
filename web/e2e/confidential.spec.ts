import { expect, test } from "@playwright/test";
import { DESK } from "../playwright.config";

test("the public site holds no organisers' pages, and the organisers' site opens to nobody else", async ({
  page,
  request,
}) => {
  for (const path of ["/admin", "/projects", "/help", "/add", "/event", "/judging", "/invite"])
    expect((await request.get(path)).status(), path).toBe(404);
  await page.goto("/me");
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByLabel("Team code")).toBeVisible();
  for (const path of ["/", "/projects", "/help", "/add", "/event", "/judging"]) {
    await page.goto(DESK + path);
    await expect(page, path).toHaveURL(`${DESK}/sign-in`);
  }
  const desk = await request.get(`${DESK}/sign-in`);
  expect(desk.headers()).toMatchObject({
    "x-robots-tag": "noindex, nofollow",
    "referrer-policy": "no-referrer",
  });
  await page.getByLabel("Email").fill("somebody@example.com");
  await page.getByLabel("Password", { exact: true }).fill("not the password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That email or password is not right.")).toBeVisible();
});
