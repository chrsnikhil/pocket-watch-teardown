import { describe, expect, it } from "vitest";
import { createBalance, weightsFor } from "./balance";
import { createDoublePendulum } from "./doublePendulum";
import { DRUM, fallen, flapsBetween, layOut } from "./flap";
import { binomial, BOARD, createGalton } from "./galton";
import { createHeart, pulseFrom } from "./heartbeat";
import { eccentricAnomaly, orbitAt, PLANETS } from "./kepler";
import { GOLDEN_ANGLE, seedAt } from "./phyllotaxis";

const seeded =
  (seed = 7) =>
  () =>
    (seed = (seed * 16807) % 2147483647) / 2147483647;

describe("the orrery", () => {
  it("solves Kepler's equation for every planet", () => {
    for (const { e } of PLANETS)
      for (let m = -6; m < 7; m += 0.37) {
        const E = eccentricAnomaly(m, e);
        expect(E - e * Math.sin(E)).toBeCloseTo(m, 9);
      }
  });
  it("sweeps equal areas in equal times, and closes its orbit", () => {
    const area = (t: number) => {
      const a = orbitAt(t, 1, 0.2056);
      const b = orbitAt(t + 0.001, 1, 0.2056);
      return a.x * b.y - a.y * b.x;
    };
    for (const t of [0.1, 0.33, 0.5, 0.8]) expect(area(t)).toBeCloseTo(area(0), 6);
    expect(orbitAt(3.25, 1, 0.2).x).toBeCloseTo(orbitAt(0.25, 1, 0.2).x, 9);
  });
});

describe("the heart", () => {
  it("beats at the rate it is given, with one tall spike in each beat", () => {
    const heart = createHeart(75);
    let spikes = 0;
    let before = 0;
    let high = false;
    for (let i = 0; i < 480 * 24; i++) {
      heart.step(1 / 480);
      if (i === 480 * 4) before = heart.beats;
      if (heart.trace > 0.5 && !high) {
        high = true;
        if (i > 480 * 4) spikes++;
      }
      if (heart.trace < 0.3) high = false;
    }
    expect(heart.beats - before).toBe(25);
    expect(Math.abs(spikes - 25)).toBeLessThanOrEqual(1);
  });
  it("keeps the spike's height at slow and fast rates", () => {
    for (const bpm of [50, 72, 150]) {
      const heart = createHeart(bpm);
      let top = 0;
      let low = 0;
      for (let i = 0; i < 480 * 8; i++) {
        heart.step(1 / 480);
        if (i > 1500) {
          top = Math.max(top, heart.trace);
          low = Math.min(low, heart.trace);
        }
      }
      expect(top, String(bpm)).toBeGreaterThan(0.6);
      expect(top, String(bpm)).toBeLessThan(1.5);
      expect(low).toBeGreaterThan(-0.6);
    }
  });
  it("reads a pulse from taps, and forgives one slip", () => {
    expect(pulseFrom([0, 800])).toBeNull();
    expect(pulseFrom([0, 800, 1600, 2400])).toBe(75);
    expect(pulseFrom([0, 800, 1600, 3100, 3900, 4700])).toBe(75);
    expect([pulseFrom([0, 10, 20]), pulseFrom([0, 9000, 18000])]).toEqual([180, 40]);
  });
});

describe("the coins", () => {
  it("all land, and pile up like ten fair turns left or right", () => {
    let sum = 0;
    let square = 0;
    let n = 0;
    for (const seed of [3, 11, 29]) {
      const board = createGalton(seeded(seed));
      board.release(150);
      for (let i = 0; i < 240 * 22; i++) board.step(1 / 240);
      expect(board.landed).toBe(150);
      board.counts.forEach((c, i) => {
        const x = i - BOARD.rows / 2;
        sum += c * x;
        square += c * x * x;
        n += c;
      });
    }
    const mean = sum / n;
    const spread = Math.sqrt(square / n - mean * mean);
    expect(Math.abs(mean)).toBeLessThan(0.3);
    expect(spread).toBeGreaterThan(1.2);
    expect(spread).toBeLessThan(2.1); // the ideal is 1.58
  });
  it("shares out the whole", () => {
    const share = binomial(10);
    expect(share).toHaveLength(11);
    expect(share.reduce((a, b) => a + b)).toBeCloseTo(1);
    expect(share[5]).toBeCloseTo(252 / 1024);
  });
});

describe("the scale", () => {
  it("comes to rest where the turning forces agree, and level when both sides weigh the same", () => {
    const scale = createBalance();
    scale.land("left", 0.2, 1.5);
    for (let i = 0; i < 480 * 20; i++) scale.step(1 / 480);
    expect(scale.angle).toBeCloseTo(scale.resting, 4);
    expect(scale.angle).toBeGreaterThan(0.1);
    scale.land("right", 0.2, 1.5);
    for (let i = 0; i < 480 * 20; i++) scale.step(1 / 480);
    expect(scale.angle).toBeCloseTo(0, 4);
  });
  it("finds the weights for any parcel", () => {
    expect(weightsFor(3.5)).toEqual([2, 1, 0.5]);
    expect(weightsFor(4)).toEqual([2, 2]);
    expect(weightsFor(0)).toEqual([]);
  });
});

describe("the flaps", () => {
  it("turn one way only", () => {
    expect(flapsBetween("A", "C")).toBe(2);
    expect(flapsBetween("C", "A")).toBe(DRUM.length - 2);
    expect(flapsBetween("X", "X")).toBe(0);
  });
  it("fall slowly at first and never go back", () => {
    let last = -1;
    for (let s = 0; s <= 1.0001; s += 0.01) {
      const a = fallen(s);
      expect(a).toBeGreaterThanOrEqual(last);
      last = a;
    }
    expect(fallen(0.5)).toBeLessThan(Math.PI / 2);
    expect(fallen(1)).toBeCloseTo(Math.PI);
  });
  it("lay words out without breaking them, in the middle", () => {
    expect(layOut("ship it", 3, 8)).toEqual(["        ", "SHIP IT ", "        "]);
    expect(layOut("Fix the bug today", 3, 8)).toEqual(["FIX THE ", "  BUG   ", " TODAY  "]);
    expect(layOut("Internationalisation", 3, 8)).toEqual(["INTERNAT", "IONALISA", "  TION  "]);
    expect(layOut("café ☕ கவிதா", 3, 8).join("")).toContain("CAFE");
    expect(layOut("", 3, 8)).toEqual(Array(3).fill(" ".repeat(8)));
  });
});

it("no angle packs seeds as evenly as the golden one", () => {
  const closest = (deg: number) => {
    const s = Array.from({ length: 300 }, (_, n) => seedAt(n, deg, 1));
    let min = Infinity;
    for (let i = 30; i < 300; i++)
      for (let j = 0; j < i; j++) min = Math.min(min, Math.hypot(s[i].x - s[j].x, s[i].y - s[j].y));
    return min;
  };
  const best = closest(GOLDEN_ANGLE);
  expect(GOLDEN_ANGLE).toBeCloseTo(137.508, 3);
  for (const other of [130, 135, 137, 138, 140, 144])
    expect(closest(other), String(other)).toBeLessThan(best * 0.8);
});

describe("the double pendulum", () => {
  it("keeps its energy", () => {
    const p = createDoublePendulum(2.2, 2.6);
    const at = p.energy;
    for (let i = 0; i < 480 * 30; i++) p.step(1 / 480);
    expect(Math.abs(p.energy - at)).toBeLessThan(Math.abs(at) * 1e-3 + 1e-3);
  });
  it("sends two almost equal starts to different places", () => {
    const a = createDoublePendulum(2.2, 2.6);
    const b = createDoublePendulum(2.2, 2.601);
    const gap = () => Math.hypot(a.angles[0] - b.angles[0], a.angles[1] - b.angles[1]);
    for (let i = 0; i < 480; i++) {
      a.step(1 / 480);
      b.step(1 / 480);
    }
    expect(gap()).toBeLessThan(0.1);
    for (let i = 0; i < 480 * 20; i++) {
      a.step(1 / 480);
      b.step(1 / 480);
    }
    expect(gap()).toBeGreaterThan(1);
  });
});
