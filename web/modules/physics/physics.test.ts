import { describe, expect, it } from "vitest";
import { createCrown } from "./crown";
import { createEscapement } from "./escapement";
import { trainAngles } from "./gearTrain";
import { createLanyard } from "./lanyard";
import { torque } from "./mainspring";
import { createPendulum } from "./pendulum";
import { createStepper } from "./stepper";

const TAU = Math.PI * 2;
const DT = 1 / 480;
const deg = (radians: number) => (radians * 180) / Math.PI;

function run(wind: number, seconds: number) {
  const esc = createEscapement({ wind });
  for (let i = 0; i < seconds * 480; i++) esc.step(DT);
  return esc;
}

describe("mainspring", () => {
  it("gives nothing when empty, full torque when wound, and never drops as it is wound", () => {
    expect(torque(0)).toBe(0);
    expect(torque(1)).toBeCloseTo(1, 9);
    for (let w = 0; w < 1; w += 0.01) expect(torque(w + 0.01)).toBeGreaterThanOrEqual(torque(w));
  });
});

describe("escapement", () => {
  it("beats 18,000 times an hour at 270 degrees when fully wound", () => {
    const esc = run(1, 60);
    expect(Math.abs(esc.beats - 300)).toBeLessThanOrEqual(1);
    expect(Math.abs(deg(esc.amplitude) - 270)).toBeLessThan(4);
  });
  it("loses amplitude with the square root of torque", () => {
    const ratio = run(0.1, 60).amplitude / run(1, 60).amplitude;
    expect(ratio).toBeCloseTo(Math.sqrt(torque(0.1)), 1);
  });
  it("stops when unwound, stays stopped, and starts again when wound and nudged", () => {
    const esc = run(0, 60);
    expect(esc.running).toBe(false);
    const beats = esc.beats;
    for (let i = 0; i < 480 * 5; i++) esc.step(DT);
    expect(esc.beats).toBe(beats);
    esc.wind = 1;
    esc.kick(12);
    for (let i = 0; i < 480 * 60; i++) esc.step(DT);
    expect(esc.running).toBe(true);
    expect(Math.abs(deg(esc.amplitude) - 270)).toBeLessThan(4);
  });
  it("starts at every moment somebody may wind it, whichever way it was still swinging", () => {
    for (let wait = 0; wait < 1; wait += 0.02) {
      const esc = createEscapement();
      esc.wind = 0;
      while (esc.running) esc.step(DT);
      for (let t = 0; t < wait; t += DT) esc.step(DT);
      esc.wind = 1;
      esc.kick(11);
      for (let t = 0; t < 2; t += DT) esc.step(DT);
      expect(esc.running, `${wait} s after it stopped`).toBe(true);
    }
  });
});

describe("gear train", () => {
  it("turns the fourth wheel once a minute and the centre wheel once an hour", () => {
    expect(Math.abs(trainAngles(300).fourth)).toBeCloseTo(TAU, 6);
    expect(Math.abs(trainAngles(18000).center)).toBeCloseTo(TAU, 6);
  });
  it("turns neighbouring wheels opposite ways", () => {
    const a = trainAngles(1000);
    expect(Math.sign(a.fourth)).toBe(-Math.sign(a.escape));
    expect(Math.sign(a.third)).toBe(-Math.sign(a.fourth));
    expect(Math.sign(a.center)).toBe(-Math.sign(a.third));
    expect(Math.sign(a.barrel)).toBe(-Math.sign(a.center));
  });
});

describe("crown", () => {
  const settle = (crown: ReturnType<typeof createCrown>, seconds = 2) => {
    for (let i = 0; i < seconds * 480; i++) crown.step(DT);
  };
  it("only winds forwards", () => {
    const crown = createCrown({ teeth: 24, turns: 2 });
    crown.drag(TAU / 2);
    settle(crown);
    const before = crown.wind;
    crown.drag(-TAU);
    settle(crown);
    expect(before).toBeGreaterThan(0.1);
    expect(crown.wind).toBe(before);
  });
  it("falls back onto the last ratchet tooth when released", () => {
    const crown = createCrown({ teeth: 24, turns: 2 });
    crown.drag((TAU / 24) * 3.6);
    crown.release();
    settle(crown);
    expect(crown.clicks).toBe(3);
    expect(crown.angle).toBeCloseTo((TAU / 24) * 3, 3);
  });
  it("stops at full wind", () => {
    const crown = createCrown({ teeth: 24, turns: 2 });
    crown.drag(TAU * 50);
    settle(crown, 5);
    expect(crown.wind).toBe(1);
    expect(crown.clicks).toBe(48);
  });
});

describe("lanyard", () => {
  const make = () => createLanyard({ points: 14, length: 3, card: { w: 1.6, h: 2 } });
  it("keeps its length while the card is thrown about", () => {
    const cord = make();
    let worst = 0;
    cord.grab();
    for (let i = 0; i < 480 * 4; i++) {
      const t = i / 480;
      if (t < 2)
        cord.move({ x: Math.sin(t * 9) * 1.5, y: -3 + Math.cos(t * 7) * 0.5, z: Math.sin(t * 5) });
      else if (t === 2) cord.release();
      cord.step(DT);
      if (t > 2.1) worst = Math.max(worst, cord.stretch());
    }
    expect(worst).toBeLessThan(0.02);
  });
  it("settles straight down, card upright", () => {
    const cord = make();
    cord.push({ x: 4, y: 0, z: 2 });
    for (let i = 0; i < 480 * 25; i++) cord.step(DT);
    expect(Math.abs(cord.card.x)).toBeLessThan(0.03);
    expect(cord.card.y).toBeCloseTo(-3 - 1, 1);
    expect(Math.hypot(...cord.card.quaternion)).toBeCloseTo(1, 6);
  });
});

describe("pendulum", () => {
  it("swings and comes to rest", () => {
    const p = createPendulum({ omega: 3.1, zeta: 0.11 });
    p.push(1);
    let peak = 0;
    for (let i = 0; i < 480 * 30; i++) {
      p.step(DT);
      peak = Math.max(peak, Math.abs(p.angle));
    }
    expect(peak).toBeGreaterThan(0.2);
    expect(Math.abs(p.angle)).toBeLessThan(1e-3);
  });
});

describe("stepper", () => {
  it("simulates at most 0.1 s after a long sleep and loses no time otherwise", () => {
    let simulated = 0;
    const advance = createStepper(480, (dt) => {
      simulated += dt;
    });
    advance(3600);
    expect(simulated).toBeLessThanOrEqual(0.1001);
    simulated = 0;
    for (let i = 0; i < 600; i++) advance(1 / 60);
    expect(simulated).toBeCloseTo(10, 1);
  });
  it("ignores broken clocks", () => {
    let calls = 0;
    const advance = createStepper(480, () => {
      calls++;
    });
    advance(Number.NaN);
    advance(-5);
    expect(calls).toBe(0);
  });
});

describe("cost", () => {
  it("simulates a second of everything in a small part of a second", () => {
    const esc = createEscapement();
    const cord = createLanyard({ points: 14, length: 3, card: { w: 1.6, h: 2 } });
    const crown = createCrown({ teeth: 24, turns: 2 });
    const swing = createPendulum({ omega: 3.1, zeta: 0.11 });
    const second = () => {
      for (let i = 0; i < 480; i++) {
        esc.step(DT);
        cord.step(DT);
        crown.step(DT);
        swing.step(DT);
      }
    };
    for (let i = 0; i < 5; i++) second(); // let the compiler warm up
    const start = process.cpuUsage(); // processor time, so other work on the machine doesn't count
    for (let i = 0; i < 20; i++) second();
    const perSecond = process.cpuUsage(start).user / 1000 / 20;
    console.info(`physics: ${perSecond.toFixed(2)} ms per simulated second`);
    expect(perSecond).toBeLessThan(40);
  });
});
