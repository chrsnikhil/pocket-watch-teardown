import { defineConfig, devices } from "@playwright/test";

/** The two sites have different host names here so that their cookies never mix, as on two real addresses. */
export const SITE = "http://127.0.0.1:3210";
export const DESK = "http://localhost:3211";

export default defineConfig({
  testDir: "e2e",
  workers: 1, // tests share one graphics card; several browsers at once starve each other
  timeout: 45_000,
  expect: { timeout: 10_000 }, // the signed-in pages wait for a real database
  use: {
    actionTimeout: 12_000,
    baseURL: SITE,
    channel: "chromium",
    launchOptions: {
      args:
        process.platform === "darwin"
          ? ["--use-angle=metal", "--enable-gpu"]
          : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    },
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    { name: "phone", use: { ...devices["Pixel 7"], viewport: { width: 360, height: 780 } } },
  ],
  webServer: [
    { command: "pnpm start", url: SITE, reuseExistingServer: true },
    { command: "pnpm start:desk", url: `${DESK}/sign-in`, reuseExistingServer: true },
  ],
});
