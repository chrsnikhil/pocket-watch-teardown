import { describe, expect, it } from "vitest";
import { checkFile, zipNames } from "./checkFile";
import { changes, EMPTY_PROJECT, missing, textProblem, tidyText } from "./project";

/** A real ZIP with stored, empty entries, built by hand so that the reader is tested against the format and not against itself. */
function zip(names: string[], comment = ""): Uint8Array<ArrayBuffer> {
  const text = new TextEncoder();
  const locals: number[] = [];
  const list: number[] = [];
  const u16 = (n: number) => [n & 255, n >> 8];
  const u32 = (n: number) => [...u16(n & 65535), ...u16(n >>> 16)];
  for (const name of names) {
    const bytes = [...text.encode(name)];
    const at = locals.length;
    locals.push(
      ...u32(0x04034b50),
      ...u16(20),
      ...Array(20).fill(0),
      ...u16(bytes.length),
      ...u16(0),
      ...bytes,
    );
    list.push(
      ...u32(0x02014b50),
      ...u16(20),
      ...u16(20),
      ...Array(20).fill(0),
      ...u16(bytes.length),
      ...Array(12).fill(0),
      ...u32(at),
      ...bytes,
    );
  }
  return new Uint8Array([
    ...locals,
    ...list,
    ...u32(0x06054b50),
    ...u32(0),
    ...u16(names.length),
    ...u16(names.length),
    ...u32(list.length),
    ...u32(locals.length),
    ...u16(comment.length),
    ...text.encode(comment),
  ]);
}
const file = (name: string, body: BlobPart) => new File([body], name);

describe("links", () => {
  it("are fixed when the meaning is clear", () => {
    expect(tidyText("live_url", " study.vercel.app ")).toBe("https://study.vercel.app");
    for (const pasted of [
      "github.com/asha/study",
      "http://www.github.com/asha/study",
      "https://github.com/asha/study.git",
      "https://github.com/asha/study/tree/main/src",
      "https://github.com/asha/study?tab=readme",
    ])
      expect(tidyText("repo_url", pasted), pasted).toBe("https://github.com/asha/study");
    expect(tidyText("name", " Study Buddy ")).toBe("Study Buddy");
  });
  it("are refused, in words, when nobody else could open them", () => {
    for (const home of [
      "http://localhost:3000",
      "localhost:5173",
      "http://127.0.0.1:8080",
      "192.168.1.4:3000",
    ])
      expect(textProblem("live_url", home), home).toMatch(/only on your own computer/);
    for (const bad of ["my project", "javascript:alert(1)", "https://vercel"])
      expect(textProblem("live_url", bad), bad).toMatch(/not a full web address/);
    for (const bad of ["https://github.com/asha", "https://bitbucket.org/a/b"])
      expect(textProblem("repo_url", bad), bad).toMatch(/repository itself/);
    expect([
      textProblem("live_url", ""),
      textProblem("repo_url", "gitlab.com/asha/study"),
      textProblem("video_url", "https://youtu.be/abc"),
    ]).toEqual(["", "", ""]);
  });
});

it("knows what is still missing, and that a video and a ZIP are not needed", () => {
  expect(missing(EMPTY_PROJECT).map((m) => m.label)).toEqual([
    "Project name",
    "In one line",
    "The problem you solve",
    "Live link",
    "Code link",
    "Slides",
  ]);
  const file = { path: "a", name: "a", size: 1 };
  const full = {
    ...EMPTY_PROJECT,
    name: "a",
    pitch: "b",
    problem: "c",
    live_url: "d",
    repo_url: "e",
    slides: file,
    zip: file,
  };
  expect(missing({ ...full, zip: null })).toEqual([]);
  expect(
    changes({ ...full, pitch: "x", zip: { ...file, path: "b" }, slides: { ...file } }, full),
  ).toEqual(["in one line", "project zip"]);
});

describe("a chosen file", () => {
  it("is accepted when it is what it says", async () => {
    expect(
      await checkFile(
        "zip",
        file("Study Buddy.ZIP", zip(["src/index.html", ".env.example"], "made with care")),
      ),
    ).toBe("");
    expect(await checkFile("slides", file("deck.pdf", "%PDF-1.7 ..."))).toBe("");
  });
  it("is stopped before a slow upload when it is not", async () => {
    const cases: [Parameters<typeof checkFile>[0], File, RegExp][] = [
      ["zip", file("code.rar", "Rar!"), /Choose a \.zip/],
      ["slides", file("deck.key", "x"), /PDF or PowerPoint/],
      ["slides", file("deck.pdf", ""), /empty/],
      ["zip", file("code.zip", "not a zip at all"), /damaged/],
      ["slides", file("photo.pdf", "\x89PNG"), /damaged/],
      ["zip", file("code.zip", zip(["app/node_modules/react/index.js"])), /node_modules/],
      ["zip", file("code.zip", zip(["app\\node_modules\\react\\index.js"])), /node_modules/],
      ["zip", file("code.zip", zip(["server/.env"])), /server\/\.env/],
      ["zip", file("code.zip", zip([".env.local"])), /secret keys/],
      ["slides", file("deck.pdf", `%PDF${"x".repeat(5 * 1024 * 1024)}`), /The limit is 5\.0 MB/],
    ];
    for (const [kind, chosen, why] of cases)
      expect(await checkFile(kind, chosen), chosen.name).toMatch(why);
  });
  it("is read by name without being unpacked", async () => {
    expect(await zipNames(new Blob([zip(["கவிதா/index.html", "a.css"])]))).toEqual([
      "கவிதா/index.html",
      "a.css",
    ]);
    await expect(zipNames(new Blob(["PK"]))).rejects.toThrow();
  });
});
