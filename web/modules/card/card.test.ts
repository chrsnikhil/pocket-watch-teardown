import { describe, expect, it } from "vitest";
import { EVENT } from "@/modules/event/config";
import { postCaption, cardFileName } from "./caption";
import { TRACK_COLOURS, traits } from "./traits";

const asha = { name: "Asha Raman", team: "Null Pointers" };
const engraving = (p: { name: string; team: string }) => {
  const t = traits(p);
  return [t.lobes, t.wave, t.twist, t.pitch, t.second].join();
};

describe("card traits", () => {
  it("never change for the same student, however the name is typed", () => {
    expect(traits({ name: "  asha   RAMAN ", team: "null pointers " })).toEqual(traits(asha));
  });
  it("give teammates the same metal and their own engraving", () => {
    const kabir = { name: "Kabir Shah", team: "Null Pointers" };
    expect(traits(kabir).metal).toEqual(traits(asha).metal);
    expect(engraving(kabir)).not.toBe(engraving(asha));
  });
  it("give almost everyone a different engraving", () => {
    const seen = new Set(
      Array.from({ length: 500 }, (_, i) =>
        engraving({ name: `Student ${i}`, team: `Team ${i % 125}` }),
      ),
    );
    expect(seen.size).toBeGreaterThanOrEqual(495);
  });
  it("use every metal, eye and mouth across a hundred students", () => {
    const all = Array.from({ length: 100 }, (_, i) =>
      traits({ name: `Student ${i}`, team: `Team ${i}` }),
    );
    expect(new Set(all.map((t) => t.metal.mid)).size).toBe(3);
    expect(new Set(all.map((t) => t.eyes)).size).toBe(4);
    expect(new Set(all.map((t) => t.mouth)).size).toBe(3);
  });
  it("let the student choose an expression without changing the engraving", () => {
    const chosen = traits({ ...asha, look: { eyes: "wink" } });
    expect(chosen.eyes).toBe("wink");
    expect(chosen.lobes).toBe(traits(asha).lobes);
  });
  it("have a colour for every track", () => {
    expect(Object.keys(TRACK_COLOURS).sort()).toEqual(EVENT.tracks.map((t) => t.name).sort());
  });
});

describe("sharing", () => {
  it("writes a caption with the team, the track and no private details", () => {
    const text = postCaption({ ...asha, track: "Student Innovation", project: "" });
    expect(text).toContain("Null Pointers");
    expect(text).toContain("Student Innovation");
    expect(text).not.toMatch(/@|\d{10}/);
  });
  it("makes safe file names in any script", () => {
    expect(cardFileName("Asha Raman", "post")).toBe("web-works-asha-raman.png");
    expect(cardFileName("../..", "print")).toBe("web-works-card-print.png");
    expect(cardFileName("கவிதா", "post")).toBe("web-works-கவிதா.png");
  });
});
