import { animate, spring, stagger } from "animejs";
import * as THREE from "three";
import { gear, type Kit, type Machine, part, pin, ring } from "../kit";
import type { Colours } from "../tracks";

const TEETH = 56;
const SMALL = 16;
const RADIUS = 2.05;
const SEAT = 1.32;

/** The first machine: one wheel that carries all seven colours, and turns the one you point at to the top. */
export function createWheel(
  kit: Kit,
  all: readonly Colours[],
): Machine & { choose(i: number | null): void; spin(by: number): void } {
  const group = new THREE.Group();
  const wheel = new THREE.Group();
  const n = all.length;
  const angleOf = (i: number) => Math.PI / 2 - (i / n) * Math.PI * 2;
  const seats = all.map((_, i) => ({
    x: Math.cos(angleOf(i)) * SEAT,
    y: Math.sin(angleOf(i)) * SEAT,
    r: 0.43,
  }));
  group.add(wheel);
  group.rotation.set(-0.12, -0.42, 0);
  part(wheel, gear(TEETH, RADIUS, 0.26, seats), kit.gold);
  for (const [r, thick] of [
    [1.86, 0.035],
    [0.78, 0.022],
  ] as const)
    part(wheel, ring(r, thick, 160), kit.brass, 0, 0, 0.13);
  for (let i = 0; i < n * 2; i++) {
    const a = angleOf(i / 2) + 0.0001;
    const r = i % 2 ? 1.62 : 0.64;
    const screw = part(
      wheel,
      pin(i % 2 ? 0.075 : 0.045, 0.07),
      kit.steel,
      Math.cos(a) * r,
      Math.sin(a) * r,
      0.14,
    );
    part(screw, new THREE.BoxGeometry(0.13, 0.018, 0.01), kit.black, 0, 0, 0.034).rotation.z =
      i * 1.3;
  }
  part(wheel, pin(0.5, 0.46, 48), kit.brass);
  part(wheel, pin(0.2, 0.62), kit.steel);
  part(wheel, ring(0.5, 0.03), kit.gold, 0, 0, 0.23);
  const stones = seats.map(({ x, y }, i) => {
    const g = new THREE.Group();
    g.position.set(x, y, 0);
    wheel.add(g);
    part(
      g,
      new THREE.SphereGeometry(0.7, 48, 16, 0, Math.PI * 2, 0, 0.55)
        .rotateX(Math.PI / 2)
        .translate(0, 0, -0.5),
      kit.paint(all[i].base, all[i].glow, { day: 0.05, night: 0.9, gloss: 1, roughness: 0.25 }),
    );
    part(g, ring(0.39, 0.045), kit.gold, 0, 0, 0.13);
    return g;
  });
  const small = part(group, gear(SMALL, (RADIUS * SMALL) / TEETH, 0.26), kit.steel);
  const reach = RADIUS + (RADIUS * SMALL) / TEETH;
  const where = 0.86;
  small.position.set(Math.cos(where) * reach, Math.sin(where) * reach, 0);
  part(group, pin(0.13, 0.7), kit.brass, small.position.x, small.position.y, 0);

  const state = { angle: 0 };
  let drift = 0.05;
  let chosen: number | null = null;
  return {
    group,
    choose(i) {
      chosen = i;
      stones.forEach((s, k) =>
        animate(s.scale, {
          x: k === i ? 1.16 : 1,
          y: k === i ? 1.16 : 1,
          duration: 420,
          ease: "out(3)",
        }),
      );
      if (i === null) return;
      const goal = (i / n) * Math.PI * 2;
      const near = goal + Math.round((state.angle - goal) / (Math.PI * 2)) * Math.PI * 2; // the short way round
      animate(state, { angle: near, ease: spring({ stiffness: 70, damping: 13 }) });
    },
    spin(by) {
      if (chosen === null) state.angle += by;
    },
    frame(seconds) {
      drift += (0.05 - drift) * (1 - Math.exp(-seconds));
      if (chosen === null) state.angle += drift * seconds;
      wheel.rotation.z = state.angle;
      small.rotation.z =
        -state.angle * (TEETH / SMALL) + where * (1 + TEETH / SMALL) + Math.PI / SMALL; // half a tooth on, so that teeth meet gaps
    },
    enter() {
      animate(
        stones.map((s) => s.scale),
        { z: [0.01, 1], delay: stagger(70), ease: spring({ stiffness: 120, damping: 11 }) },
      );
      drift = 1.4;
    },
    act() {},
  };
}
