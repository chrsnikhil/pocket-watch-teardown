// Makes public/tracks/*.webp, the pictures shown where the machines cannot run. Start the public site first, then: node scripts/track-stills.mjs
import { writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const SIZE = 900;
const WIDTH = 1500;
const places = [
  "wheel",
  "edtech",
  "healthtech",
  "fintech",
  "e-commerce",
  "productivity",
  "sustainability",
  "innovation",
];
const browser = await chromium.launch({
  channel: "chromium",
  args: ["--use-angle=metal", "--enable-gpu"],
});
const page = await (
  await browser.newContext({ viewport: { width: WIDTH, height: SIZE } })
).newPage();
const desk = await browser.newPage(); // the site refuses data: addresses, so pictures are converted on a blank page
await page.goto(process.env.SITE_URL ?? "http://127.0.0.1:3210/tracks");
await page.waitForSelector("[data-testid=tracks][data-state=live]");
await page.addStyleTag({
  content:
    "html, body, [data-testid=tracks] { background: none !important } header, footer, section, section ~ div { visibility: hidden !important }",
});
for (const [i, name] of places.entries()) {
  await page.evaluate((place) => {
    const s = document.querySelector(`[data-place="${place}"]`);
    scrollTo({ top: s.offsetTop + s.offsetHeight / 2 - innerHeight / 2, behavior: "instant" });
  }, i);
  await page.waitForTimeout(name === "fintech" ? 9000 : 4600); // long enough for the coins to land and the words to turn
  const png = await page.screenshot({
    omitBackground: true,
    clip: { x: Math.round(WIDTH * 0.69 - SIZE / 2), y: 0, width: SIZE, height: SIZE },
  });
  const webp = await desk.evaluate(async (data) => {
    const picture = await createImageBitmap(
      await (await fetch(`data:image/png;base64,${data}`)).blob(),
    );
    const canvas = new OffscreenCanvas(picture.width, picture.height);
    canvas.getContext("2d").drawImage(picture, 0, 0);
    const bytes = new Uint8Array(
      await (await canvas.convertToBlob({ type: "image/webp", quality: 0.82 })).arrayBuffer(),
    );
    return btoa(bytes.reduce((s, b) => s + String.fromCharCode(b), ""));
  }, png.toString("base64"));
  await writeFile(
    new URL(`../public/tracks/${name}.webp`, import.meta.url),
    Buffer.from(webp, "base64"),
  );
  console.log(name, Math.round((webp.length * 0.75) / 1024), "KB");
}
await browser.close();
