import { describe, expect, it } from "vitest";
import { createResolutionGovernor, pickQuality } from "./quality";
import { storyAt } from "./story";

const phone = { webgl2: true, reducedMotion: false, saveData: false, cores: 8, memory: 8 };

describe("quality", () => {
  it.each([
    [phone, "high"],
    [{ ...phone, cores: 4 }, "balanced"],
    [{ ...phone, memory: 3 }, "balanced"],
    [{ ...phone, webgl2: false }, "still"],
    [{ ...phone, reducedMotion: true }, "still"],
    [{ ...phone, saveData: true }, "still"],
  ] as const)("%o is %s", (device, quality) => expect(pickQuality(device)).toBe(quality));

  const feed = (gap: () => number, frames = 450) => {
    const g = createResolutionGovernor();
    for (let i = 0; i < frames; i++) g.sample(gap());
    return g.scale;
  };
  it("keeps full resolution at 60 fps and at a battery-saving 30 fps cap", () => {
    expect(feed(() => 16.7)).toBe(1);
    expect(feed(() => 33.3)).toBe(1);
  });
  it("lowers resolution when frames are really slow", () =>
    expect(feed(() => 26)).toBeLessThan(0.75));
});

describe("story", () => {
  const stops = [
    { at: 0, time: 0, shift: 1 },
    { at: 1000, time: 100, shift: -1 },
    { at: 2000, time: 40, shift: 1 },
  ];
  it("rests on each chapter and runs backwards between the later ones", () => {
    expect(storyAt(-50, stops).time).toBe(0);
    expect(storyAt(150, stops).time).toBe(0);
    expect(storyAt(500, stops).time).toBe(50);
    expect(storyAt(1100, stops).time).toBe(100);
    expect(storyAt(1500, stops).time).toBe(70);
    expect(storyAt(9999, stops)).toMatchObject({ time: 40, index: 2 });
  });
});
