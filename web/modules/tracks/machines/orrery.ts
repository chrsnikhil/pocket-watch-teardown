import { animate, spring, stagger } from "animejs";
import * as THREE from "three";
import { orbitAt, PLANETS } from "@/modules/physics/kepler";
import {
  type Kit,
  type Machine,
  many,
  part,
  put,
  ring,
  rod,
  type Say,
  seeded,
  turned,
} from "../kit";
import type { Colours } from "../tracks";

const REACH = [0.62, 0.92, 1.26, 1.6, 2.02, 2.42];
const SIZE = [0.075, 0.11, 0.12, 0.09, 0.21, 0.175];
const FACE = 2.72;
const MOONS_A_YEAR = 13.37;
const SKIN = [
  ["#b9aa96", "#dccfbc"],
  ["#e6c58c", "#ffe0a3"],
  ["#3f7fd0", "#6cb0ff"],
  ["#c4562f", "#ff8a5c"],
  ["#d3a676", "#ffcf9b"],
  ["#dcc38b", "#ffe6a8"],
];

/** A table orrery: every planet on its own ellipse, on its own arm, at its own true speed. */
export function createOrrery(kit: Kit, paint: Colours, say: Say): Machine {
  const group = new THREE.Group();
  const table = new THREE.Group();
  group.add(table);
  group.position.y = 0.25;
  table.rotation.set(0.68, 0, 0.06);
  part(
    table,
    new THREE.CylinderGeometry(FACE, FACE, 0.1, 128),
    kit.paint(paint.deep, paint.glow, { day: 0.02, night: 0.1 }),
    0,
    -0.05,
  );
  part(table, ring(FACE, 0.055, 160).rotateX(Math.PI / 2), kit.gold);
  part(
    table,
    turned([0.5, -0.1], [0.42, -0.3], [0.2, -0.45], [0.16, -1.2], [0.24, -1.35], [0.24, -1.6]),
    kit.brass,
  );
  for (const [i, a] of REACH.entries()) {
    const e = PLANETS[i].e;
    const track = part(
      table,
      ring(1, 0.006 / a, 128).rotateX(Math.PI / 2),
      kit.gold,
      -a * e,
      0.008,
    );
    track.scale.set(a, a, a * Math.sqrt(1 - e * e));
    track.castShadow = false;
  }
  const months = many(table, new THREE.BoxGeometry(0.02, 0.02, 0.13), kit.gold, 12);
  const stars = many(
    table,
    new THREE.SphereGeometry(0.012, 6, 4),
    kit.paint("#fff6dc", "#ffffff", { day: 0.5 }),
    90,
  );
  const random = seeded(41);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    put(months, i, Math.cos(a) * 2.58, 0.01, Math.sin(a) * 2.58, 1, 0, -a + Math.PI / 2, 0);
  }
  for (let i = 0; i < 90; i++) {
    const a = random() * 7;
    const r = Math.sqrt(random()) * 2.5;
    put(stars, i, Math.cos(a) * r, 0.004, Math.sin(a) * r, 0.5 + random());
  }

  const sun = part(
    table,
    new THREE.SphereGeometry(0.31, 48, 32),
    kit.paint("#ff9d1e", "#ff9a1a", { day: 0.8, night: 1.4 }),
    0,
    0.42,
  );
  part(table, rod(0.035, 0.5), kit.gold, 0, 0.2);
  const planets = PLANETS.map((p, i) => {
    const height = 0.4 - i * 0.045;
    const arm = part(
      table,
      new THREE.BoxGeometry(1, 0.022, 0.03).translate(0.5, 0, 0),
      kit.brass,
      0,
      0.3 - i * 0.045,
    );
    const body = new THREE.Group();
    table.add(body);
    part(
      body,
      new THREE.SphereGeometry(SIZE[i], 32, 24),
      kit.paint(SKIN[i][0], SKIN[i][1], { night: 0.55 }),
    );
    part(body, rod(0.012, 0.13), kit.gold, 0, -SIZE[i] * 0.9 - 0.02);
    if (p.name === "Saturn") {
      const rings = part(
        body,
        new THREE.RingGeometry(0.23, 0.36, 64).rotateX(-Math.PI / 2),
        kit.paint("#e7d3a4", "#ffe6a8", { night: 0.5 }),
      );
      rings.rotation.set(0.3, 0, 0.35);
      (rings.material as THREE.Material).side = THREE.DoubleSide;
    }
    return { ...p, arm, body, height: height + SIZE[i], a: REACH[i], grown: 1 };
  });
  const moon = part(
    table,
    new THREE.SphereGeometry(0.036, 16, 12),
    kit.paint("#e8e4da", "#ffffff", { night: 0.7 }),
  );
  const state = { years: 0.6 };

  return {
    group,
    step(dt) {
      state.years += 0.035 * dt;
    },
    frame() {
      for (const p of planets) {
        const at = orbitAt(state.years / p.years + 0.37 * p.a, p.a, p.e);
        const far = Math.hypot(at.x, at.y);
        p.body.position.set(at.x * p.grown, p.height, -at.y * p.grown);
        p.body.scale.setScalar(Math.max(0.001, p.grown));
        p.arm.scale.x = Math.max(0.001, far * p.grown);
        p.arm.rotation.y = Math.atan2(at.y, at.x);
        if (p.name === "Earth") {
          const m = state.years * MOONS_A_YEAR * Math.PI * 2;
          moon.position.set(
            p.body.position.x + Math.cos(m) * 0.2,
            p.height + 0.05,
            p.body.position.z - Math.sin(m) * 0.2,
          );
        }
      }
      sun.rotation.y = state.years * 3;
    },
    enter() {
      animate(planets, {
        grown: [0, 1],
        delay: stagger(110),
        ease: spring({ stiffness: 60, damping: 12 }),
      });
      animate(sun.scale, {
        x: [0.2, 1],
        y: [0.2, 1],
        z: [0.2, 1],
        ease: spring({ stiffness: 90, damping: 9 }),
      });
    },
    act() {
      animate(state, { years: state.years + 1, duration: 4200, ease: "inOut(2)" });
      say(
        `One year: Mercury goes round ${(1 / PLANETS[0].years).toFixed(1)} times, and Saturn moves only ${Math.round(360 / PLANETS[5].years)} degrees.`,
      );
    },
  };
}
