import { animate, spring } from "animejs";
import * as THREE from "three";
import { createHeart, pulseFrom } from "@/modules/physics/heartbeat";
import { GOLDEN_ANGLE } from "@/modules/physics/phyllotaxis";
import { type Kit, type Machine, many, part, put, ring, type Say } from "../kit";
import type { Colours } from "../tracks";

const BEADS = 1900;
const SAMPLES = 420;
const LINE = 0.03;
const ROUND = 2.45;
const LAP = 4.6;
const SCALE = 1.34;
const FORGET = 2500;

/** How far the surface of a heart is from its centre in one direction, from its equation. */
function reach(x: number, y: number, z: number): number {
  let r = 1.7;
  const outside = (q: number) => {
    const [a, b, c] = [x * q, y * q, z * q];
    const s = a * a + 2.25 * c * c + b * b - 1;
    return s * s * s - a * a * b * b * b - 0.1125 * c * c * b * b * b > 0;
  };
  while (r > 0.05 && outside(r)) r -= 0.01;
  return r;
}

/** A heart of ruby beads. The squeeze starts at its tip and travels up, and the signal that causes it runs round the ring. */
export function createHeartMachine(kit: Kit, paint: Colours, say: Say): Machine {
  const group = new THREE.Group();
  const heart = createHeart(72);
  const body = new THREE.Group();
  group.add(body);
  body.position.y = 0.05;
  body.rotation.y = -0.3;
  const beads = many(
    body,
    new THREE.SphereGeometry(0.052, 12, 8),
    kit.paint("#a80d22", "#ff3350", { day: 0.08, night: 0.42, roughness: 0.2, gloss: 0.8 }),
    BEADS,
  );
  const points: [number, number, number][] = [];
  for (let i = 0; i < BEADS; i++) {
    const y = 1 - ((i + 0.5) / BEADS) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = (i * GOLDEN_ANGLE * Math.PI) / 180;
    const d = [Math.cos(a) * r, y, Math.sin(a) * r] as const;
    const far = reach(...d) * SCALE;
    points.push([d[0] * far, d[1] * far, d[2] * far]);
  }
  // the spiral puts them closer together at the tip than on the lobes, so each bead is as large as the room it has
  const sizes = points.map((p, i) => {
    const near = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89]
      .flatMap((n) => [points[i - n], points[i + n]])
      .filter(Boolean)
      .map((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]))
      .sort((a, b) => a - b);
    return Math.min(1.75, (near[0] + near[1] + near[2] + near[3]) / 4 / 0.104);
  });
  const core = new THREE.SphereGeometry(1, 72, 48);
  const at = core.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < at.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(at, i).normalize();
    const far = reach(v.x, v.y, v.z) * SCALE * 0.965;
    at.setXYZ(i, v.x * far, v.y * far, v.z * far);
  }
  core.computeVertexNormals();
  const inner = part(
    body,
    core,
    kit.paint("#3a0510", "#ff3350", { night: 0.05, roughness: 0.7, gloss: 0 }),
  );

  const hoop = new THREE.Group();
  hoop.rotation.set(0.34, 0, 0.1);
  group.add(hoop);
  part(hoop, ring(ROUND, 0.045, 160).rotateX(Math.PI / 2), kit.brass, 0, -0.62);
  part(hoop, ring(ROUND, 0.02, 160).rotateX(Math.PI / 2), kit.gold, 0, 1.1);
  const line = new THREE.BufferGeometry();
  const place = new Float32Array(SAMPLES * 6);
  const shade = new Float32Array(SAMPLES * 6);
  const index: number[] = [];
  for (let i = 0; i < SAMPLES; i++) {
    const a = i * 2;
    const b = ((i + 1) % SAMPLES) * 2;
    index.push(a, a + 1, b, a + 1, b + 1, b);
  }
  line.setAttribute(
    "position",
    new THREE.BufferAttribute(place, 3).setUsage(THREE.DynamicDrawUsage),
  );
  line.setAttribute("color", new THREE.BufferAttribute(shade, 3).setUsage(THREE.DynamicDrawUsage));
  line.setIndex(index);
  const signal = new THREE.Mesh(
    line,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  signal.frustumCulled = false;
  hoop.add(signal);
  const values = new Float32Array(SAMPLES);
  const glow = new THREE.Color(paint.glow);
  let head = 0;
  let clock = 0;
  const grown = { k: 1 };
  let taps: number[] = [];
  for (let i = 0; i < 480 * 3; i++) heart.step(1 / 480);
  const draw = (value: number) => value * 1.15 - 0.45;

  return {
    group,
    step(dt) {
      heart.step(dt);
      clock += dt;
      const each = LAP / SAMPLES;
      while (clock > each) {
        clock -= each;
        head = (head + 1) % SAMPLES;
        values[head] = heart.trace;
      }
    },
    frame() {
      for (let i = 0; i < BEADS; i++) {
        const [x, y, z] = points[i];
        const k = (1.02 - 0.17 * heart.squeeze((y + SCALE) * 0.32)) * grown.k;
        put(beads, i, x * k, y * k, z * k, sizes[i]);
      }
      beads.instanceMatrix.needsUpdate = true;
      inner.scale.setScalar(Math.max(0.001, (1 - 0.165 * heart.squeeze(0.4)) * grown.k));
      body.rotation.z = 0.04 * heart.squeeze(0.2);
      const each = (Math.PI * 2 * ROUND) / SAMPLES;
      for (let i = 0; i < SAMPLES; i++) {
        const y = draw(values[i]);
        const rise =
          (draw(values[(i + 1) % SAMPLES]) - draw(values[(i + SAMPLES - 1) % SAMPLES])) / 2;
        const far = Math.hypot(each, rise);
        const a = -(i / SAMPLES) * Math.PI * 2;
        const along = ((rise / far) * LINE) / ROUND;
        const up = (each / far) * LINE;
        const age = ((head - i + SAMPLES) % SAMPLES) / SAMPLES;
        const k = age > 0.97 ? 0 : (1 - age) ** 1.4 * 0.9 + 0.05; // square to the line, so it keeps its width where it climbs
        place.set(
          [
            Math.cos(a + along) * ROUND,
            y + up,
            Math.sin(a + along) * ROUND,
            Math.cos(a - along) * ROUND,
            y - up,
            Math.sin(a - along) * ROUND,
          ],
          i * 6,
        );
        shade.set([glow.r * k, glow.g * k, glow.b * k, glow.r * k, glow.g * k, glow.b * k], i * 6);
      }
      line.getAttribute("position").needsUpdate = line.getAttribute("color").needsUpdate = true;
    },
    enter() {
      animate(grown, { k: [0.3, 1], ease: spring({ stiffness: 80, damping: 9 }) });
    },
    act() {
      const now = performance.now();
      if (now - (taps.at(-1) ?? -FORGET) >= FORGET) taps = [];
      taps = [...taps, now].slice(-9);
      const bpm = pulseFrom(taps);
      animate(hoop.scale, { x: [1.05, 1], z: [1.05, 1], duration: 420, ease: "out(3)" });
      if (bpm === null)
        return say(
          taps.length === 1
            ? "Find your pulse at the wrist, and keep tapping with it."
            : "Once more.",
        );
      heart.bpm = bpm;
      say(`${bpm} beats a minute. The heart now beats with yours.`);
    },
  };
}
