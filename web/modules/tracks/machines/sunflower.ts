import { animate, spring } from "animejs";
import * as THREE from "three";
import { createPendulum } from "@/modules/physics/pendulum";
import { GOLDEN_ANGLE, seedAt } from "@/modules/physics/phyllotaxis";
import { type Kit, type Machine, many, part, put, type Say, turned } from "../kit";
import type { Colours } from "../tracks";

const SEEDS = 720;
const RADIUS = 1.42;
const SPREAD = RADIUS / Math.sqrt(SEEDS);
const PETALS = [21, 34];
const EVEN = 0.06;

/** A petal: a pointed oval, bent back and folded a little along its middle. */
function petal(long: number, wide: number, bend: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(wide, long, 6, 12).translate(0, long / 2, 0);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const v = p.getY(i) / long;
    const x = p.getX(i) * Math.sin(Math.PI * Math.min(1, 0.1 + v * 0.9)) ** 0.75;
    p.setXYZ(i, x, v * long, -bend * v * v + Math.abs(x) * 0.5);
  }
  g.computeVertexNormals();
  return g;
}

/** A sunflower that grows seed by seed and turns to the light, which is wherever you point. */
export function createSunflower(kit: Kit, paint: Colours, say: Say): Machine {
  const group = new THREE.Group();
  const head = new THREE.Group();
  const neck = new THREE.Vector3(0, 0.45, 0);
  group.add(head);
  head.position.copy(neck);
  group.scale.setScalar(0.9);
  const green = kit.paint(paint.base, paint.glow, { night: 0.14, roughness: 0.55 });
  const yellow = kit.paint("#f09a08", "#ffc21f", {
    day: 0.1,
    night: 0.32,
    roughness: 0.6,
    gloss: 0.1,
  });
  const leafy = kit.paint(paint.base, paint.glow, { night: 0.16, roughness: 0.55 });
  yellow.side = leafy.side = THREE.DoubleSide;
  part(
    head,
    turned(
      [0.001, -0.42],
      [0.3, -0.38],
      [1.1, -0.18],
      [RADIUS + 0.06, -0.02],
      [RADIUS, 0.03],
      [1.0, 0.13],
      [0.5, 0.19],
      [0.001, 0.21],
    ).rotateX(Math.PI / 2),
    kit.paint("#3a2410", paint.glow, { night: 0.05, roughness: 0.8 }),
  );
  const seeds = many(
    head,
    new THREE.SphereGeometry(1, 10, 7),
    new THREE.MeshStandardMaterial({ roughness: 0.55, envMapIntensity: 0.5 }),
    SEEDS,
  );
  const rows = PETALS.map((n, i) =>
    many(head, petal(i ? 1.02 : 0.86, 0.46, i ? 0.42 : 0.2), yellow, n),
  );
  const heart = new THREE.Color("#7d9a2c");
  const middle = new THREE.Color("#5b3413");
  const rim = new THREE.Color("#c98a2b");
  const tint = new THREE.Color();
  for (let n = 0; n < SEEDS; n++) {
    const k = n / SEEDS;
    seeds.setColorAt(
      n,
      k < 0.35
        ? tint.copy(heart).lerp(middle, k / 0.35)
        : tint.copy(middle).lerp(rim, (k - 0.35) / 0.65),
    );
  }
  const stem = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.1, -5.2, -0.6),
    new THREE.Vector3(-0.22, -3.2, -0.5),
    new THREE.Vector3(0.12, -1.3, -0.62),
    new THREE.Vector3(0, 0.2, -0.75),
    new THREE.Vector3(0, 0.55, -0.35),
  ]);
  part(group, new THREE.TubeGeometry(stem, 60, 0.12, 16), green);
  const leaves = [
    [-1, -1.75, 0.5],
    [1, -2.3, -0.4],
  ].map(([s, y, turn]) => {
    const l = part(group, petal(1.7, 1.15, 0.8), leafy, 0, y, -0.52);
    l.rotation.set(0.35, turn, -s * 1.12);
    return l;
  });

  const wind = createPendulum({ omega: 1.7, zeta: 0.06 });
  const angle = { now: GOLDEN_ANGLE, goal: GOLDEN_ANGLE };
  const state = { seeds: 0, petals: 0 };
  const look = { x: -0.35, y: 0.1, vx: 0, vy: 0, toX: -0.35, toY: 0.1 };
  let drawn = "";
  let gust = 0;
  const layout = () => {
    for (let n = 0; n < SEEDS; n++) {
      const { x, y, r } = seedAt(n, angle.now, SPREAD);
      const k = Math.min(1, Math.max(0, (state.seeds - n) / 40));
      const s = (0.026 + 0.017 * (r / RADIUS)) * k;
      put(seeds, n, x, y, 0.2 - 0.17 * (r / RADIUS) ** 2, [s, s, s * 1.5]);
    }
    rows.forEach((row, i) => {
      for (let n = 0; n < PETALS[i]; n++) {
        const a = (n / PETALS[i]) * Math.PI * 2 + i * 0.1;
        const k = Math.min(1, Math.max(0, state.petals * 1.6 - (n / PETALS[i]) * 0.6));
        put(
          row,
          n,
          Math.cos(a) * (RADIUS - 0.06),
          Math.sin(a) * (RADIUS - 0.06),
          i ? -0.05 : 0.02,
          Math.max(0.001, k),
          0,
          0,
          a - Math.PI / 2,
        );
      }
      row.instanceMatrix.needsUpdate = true;
    });
    seeds.instanceMatrix.needsUpdate = true;
  };
  return {
    group,
    step(dt) {
      gust -= dt;
      if (gust < 0) {
        gust = 2.4 + Math.random() * 3;
        wind.push(0.05 + Math.random() * 0.08);
      }
      wind.step(dt);
      const w = 3.4;
      look.vx += (w * w * (look.toX - look.x) - 2 * w * look.vx) * dt;
      look.x += look.vx * dt;
      look.vy += (w * w * (look.toY - look.y) - 2 * w * look.vy) * dt;
      look.y += look.vy * dt;
      angle.now += (angle.goal - angle.now) * (1 - Math.exp(-7 * dt));
    },
    frame() {
      const now = `${angle.now.toFixed(4)} ${state.seeds.toFixed(1)} ${state.petals.toFixed(3)}`;
      if (now !== drawn) {
        drawn = now;
        layout();
      }
      head.rotation.set(-look.y, look.x, wind.angle * 0.6);
      group.rotation.z = wind.angle * 0.5;
      leaves.forEach((l, i) => {
        l.rotation.y = (i ? -0.4 : 0.5) + wind.angle * 1.4;
      });
    },
    enter() {
      animate(state, { seeds: [0, SEEDS + 40], duration: 2600, ease: "out(2)" });
      animate(state, { petals: [0, 1], delay: 500, ease: spring({ stiffness: 34, damping: 8 }) });
    },
    act(value) {
      const degrees = Number(value);
      if (!Number.isFinite(degrees)) return;
      const golden = Math.abs(degrees - GOLDEN_ANGLE) < EVEN;
      angle.goal = golden ? GOLDEN_ANGLE : degrees;
      say(
        golden
          ? "137.5 degrees: every seed has the same room, and none is wasted."
          : `${degrees.toFixed(1)} degrees: the seeds line up and leave gaps.`,
      );
    },
    point(x, y) {
      look.toX = x * 0.75;
      look.toY = y * 0.5;
    },
  };
}
