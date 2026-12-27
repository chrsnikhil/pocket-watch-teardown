import { describe, expect, it } from "vitest";
import { gongNotes, strike, swing, wireRoots } from "./gong";

describe("a repeater's gong", () => {
  it("has the known shapes of a wire clamped at one end", () => {
    const known = [1.8751, 4.6941, 7.8548, 10.9955];
    for (const [i, b] of wireRoots(4).entries()) expect(b).toBeCloseTo(known[i], 3);
    for (const b of wireRoots(4)) {
      expect(swing(b, 0)).toBeCloseTo(0, 9);
      expect(Math.abs(swing(b, 1))).toBeCloseTo(1, 6);
    }
  });
  it("sounds like a bell: its second note is 6.27 times the first, not twice", () => {
    const [first, second] = gongNotes(170);
    expect(first.hertz).toBe(170);
    expect(second.hertz / first.hertz).toBeCloseTo(6.267, 2);
  });
  it("is struck near its foot, where the lowest shape hardly moves", () => {
    const [first, second] = gongNotes(170);
    expect(second.gain).toBeGreaterThan(first.gain);
  });
  it("starts from silence, stays within range and dies away", () => {
    const rate = 24_000;
    const s = strike(170, 3, rate);
    const loudness = (from: number, to: number) =>
      Math.sqrt(
        s.slice(from * rate, to * rate).reduce((n, x) => n + x * x, 0) / ((to - from) * rate),
      );
    expect(s).toHaveLength(3 * rate);
    expect(s[0]).toBe(0);
    expect(s.every((x) => Math.abs(x) <= 0.9001)).toBe(true);
    expect(loudness(1, 1.5)).toBeLessThan(loudness(0, 0.5) / 2);
    expect(loudness(2.5, 3)).toBeLessThan(0.1);
  });
});
