import { animate, stagger } from "animejs";
import * as THREE from "three";
import { createDoublePendulum } from "@/modules/physics/doublePendulum";
import { type Kit, type Machine, many, part, pin, put, type Say, turned } from "../kit";
import type { Colours } from "../tracks";

const START = [2.05, 2.75] as const;
const APART = 0.0015;
const ARM = 1.12;
const TRAIL = 110;
const TOP = 0.5;
const SPEED = 0.82;
const FAR = 1;

/** Seven double pendulums, let go together from almost the same place. The arms are solved, not animated. */
export function createPendulums(
  kit: Kit,
  paint: Colours,
  all: readonly Colours[],
  say: Say,
): Machine {
  const group = new THREE.Group();
  const n = all.length;
  group.rotation.y = -0.2;
  group.position.y = 0.15;
  part(
    group,
    turned(
      [0.95, -2.78],
      [0.95, -2.66],
      [0.6, -2.58],
      [0.16, -2.4],
      [0.075, -2.1],
      [0.075, TOP - 0.1],
      [0.12, TOP + 0.06],
      [0.001, TOP + 0.1],
    ),
    kit.brass,
    0,
    0,
    -0.62,
  );
  part(
    group,
    turned([1.05, -2.9], [1.05, -2.78], [0.001, -2.78]),
    kit.paint("#2b2824", paint.glow, { night: 0.12 }),
    0,
    0,
    -0.62,
  );
  part(group, pin(0.05, 1), kit.steel, 0, TOP, -0.15);
  part(group, pin(0.11, 0.08), kit.gold, 0, TOP, 0.34);
  const arms = many(
    group,
    new THREE.BoxGeometry(0.045, ARM, 0.02).translate(0, -ARM / 2, 0),
    kit.steel,
    n * 2,
  );
  const weights = many(group, pin(1, 0.05, 32), kit.gold, n);
  const bobs = all.map((c) =>
    part(
      group,
      new THREE.SphereGeometry(0.125, 28, 20),
      kit.paint(c.glow, c.glow, { day: 0.05, night: 0.9, roughness: 0.25, gloss: 0.8 }),
    ),
  );

  // each trail is a ribbon in the plane of the swing, thin and dark at its old end
  const place = new Float32Array(n * TRAIL * 6);
  const shade = new Float32Array(n * TRAIL * 6);
  const index: number[] = [];
  const tones = all.map((c) => new THREE.Color(c.glow));
  for (let p = 0; p < n; p++)
    for (let i = 0; i < TRAIL - 1; i++) {
      const v = (p * TRAIL + i) * 2;
      index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
  const ribbon = new THREE.BufferGeometry();
  ribbon.setAttribute(
    "position",
    new THREE.BufferAttribute(place, 3).setUsage(THREE.DynamicDrawUsage),
  );
  ribbon.setAttribute("color", new THREE.BufferAttribute(shade, 3));
  ribbon.setIndex(index);
  for (let p = 0; p < n; p++)
    for (let i = 0; i < TRAIL; i++) {
      const k = (1 - i / TRAIL) ** 1.8 * 0.42;
      const { r, g, b } = tones[p];
      shade.set([r * k, g * k, b * k, r * k, g * k, b * k], (p * TRAIL + i) * 6);
    }
  const trail = new THREE.Mesh(
    ribbon,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  trail.frustumCulled = false;
  group.add(trail);

  const depth = (i: number) => 0.28 - i * 0.075;
  const make = () => all.map((_, i) => createDoublePendulum(START[0], START[1] + i * APART));
  const hand = { a: 0, b: 0, held: true };
  let swings = make();
  let old: Float32Array[] = all.map(() => new Float32Array(TRAIL * 2));
  let clock = 0;
  let sample = 0;
  let parted = false;
  const tip = (i: number) => {
    const [a, b] = hand.held ? [hand.a, hand.b + i * APART] : swings[i].angles;
    return {
      a,
      b,
      x: Math.sin(a) * ARM,
      y: TOP - Math.cos(a) * ARM,
      x2: (Math.sin(a) + Math.sin(b)) * ARM,
      y2: TOP - (Math.cos(a) + Math.cos(b)) * ARM,
    };
  };
  const wipe = () => {
    old = all.map((_, i) => {
      const t = tip(i);
      const all = new Float32Array(TRAIL * 2);
      for (let k = 0; k < TRAIL; k++) all.set([t.x2, t.y2], k * 2);
      return all;
    });
  };
  function lift() {
    if (!hand.held) {
      const [a, b] = swings[0].angles;
      const near = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
      hand.a = near(a);
      hand.b = near(b);
      hand.held = true;
    }
    animate(hand, {
      a: START[0],
      b: START[1],
      duration: 1300,
      ease: "inOut(3)",
      onUpdate: wipe,
      onComplete: () => {
        swings = make();
        hand.held = false;
        clock = 0;
        parted = false;
        wipe();
      },
    });
  }
  wipe();
  return {
    group,
    step(dt) {
      if (hand.held) return;
      for (const s of swings) s.step(dt * SPEED);
      clock += dt;
      sample += dt;
      if (sample > 1 / 90) {
        sample = 0;
        old.forEach((t, i) => {
          t.copyWithin(2, 0, TRAIL * 2 - 2);
          const p = tip(i);
          t[0] = p.x2;
          t[1] = p.y2;
        });
      }
      if (!parted) {
        const [a, b] = swings[0].angles;
        const [c, d] = swings[n - 1].angles;
        if (Math.hypot(a - c, b - d) > FAR) {
          parted = true;
          say(
            `They began less than one degree apart. After ${clock.toFixed(0)} seconds they went separate ways.`,
          );
        }
      }
    },
    frame() {
      for (let i = 0; i < n; i++) {
        const t = tip(i);
        const z = depth(i);
        put(arms, i * 2, 0, TOP, z, 1, 0, 0, t.a);
        put(arms, i * 2 + 1, t.x, t.y, z + 0.03, 1, 0, 0, t.b);
        put(weights, i, t.x, t.y, z + 0.01, [0.09, 0.09, 1]);
        bobs[i].position.set(t.x2, t.y2, z);
        const line = old[i];
        for (let k = 0; k < TRAIL; k++) {
          const x = k ? line[k * 2] : t.x2;
          const y = k ? line[k * 2 + 1] : t.y2;
          const q = Math.min(TRAIL - 1, k + 1);
          const dx = x - line[q * 2];
          const dy = y - line[q * 2 + 1];
          const far = Math.hypot(dx, dy) || 1;
          const w = 0.036 * (1 - k / TRAIL);
          place.set(
            [x - (dy / far) * w, y + (dx / far) * w, z, x + (dy / far) * w, y - (dx / far) * w, z],
            (i * TRAIL + k) * 6,
          );
        }
      }
      arms.instanceMatrix.needsUpdate = weights.instanceMatrix.needsUpdate = true;
      ribbon.getAttribute("position").needsUpdate = true;
    },
    enter() {
      animate(
        bobs.map((b) => b.scale),
        { x: [0, 1], y: [0, 1], z: [0, 1], delay: stagger(60), duration: 500, ease: "out(4)" },
      );
      if (hand.held && !hand.a) lift();
    },
    act() {
      say("Lifted together, let go together.");
      lift();
    },
  };
}
