import { clamp } from "./mainspring";

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
export interface Lanyard {
  /** x, y, z of each ribbon point, from the fixed end to the clip. */
  readonly points: Float64Array;
  readonly card: Vec3 & { quaternion: [number, number, number, number] };
  grab(): void;
  move(to: Vec3): void;
  release(): void;
  push(velocity: Vec3): void;
  step(dt: number): void;
  /** Largest relative stretch of any ribbon segment. */
  stretch(): number;
}

const GRAVITY = 30;
const AIR = 0.6;
const FACE_FORWARD = 26;
const SUBSTEPS = 4;
const HAND_SPEED = 45;

/**
 * An ID card on a ribbon, by position-based dynamics. The ribbon is a chain of particles; the card is a rigid
 * triangle of three (the clip and its two lower corners), so it swings, tilts and twists without extra code.
 */
export function createLanyard({
  points: count,
  length,
  card: size,
}: {
  points: number;
  length: number;
  card: { w: number; h: number };
}): Lanyard {
  const clip = count - 1;
  const left = count;
  const right = count + 1;
  const total = count + 2;
  const segment = length / clip;
  const pos = new Float64Array(total * 3);
  const prev = new Float64Array(total * 3);
  const invMass = new Float64Array(total).fill(1);
  for (let i = 0; i < count; i++) pos[i * 3 + 1] = -i * segment;
  pos.set([-size.w / 2, -length - size.h, 0], left * 3);
  pos.set([size.w / 2, -length - size.h, 0], right * 3);
  prev.set(pos);
  invMass[0] = 0;
  invMass[clip] = invMass[left] = invMass[right] = 0.5;

  const side = Math.hypot(size.w / 2, size.h);
  const links: [number, number, number][] = [];
  for (let i = 0; i < clip; i++) links.push([i, i + 1, segment]);
  links.push([clip, left, side], [clip, right, side], [left, right, size.w]);

  const points = pos.subarray(0, count * 3);
  const card = { x: 0, y: 0, z: 0, quaternion: [0, 0, 0, 1] as [number, number, number, number] };
  const hand = { x: 0, y: -length, z: 0 };
  let held = false;

  const distance = (a: number, b: number) =>
    Math.hypot(
      pos[b * 3] - pos[a * 3],
      pos[b * 3 + 1] - pos[a * 3 + 1],
      pos[b * 3 + 2] - pos[a * 3 + 2],
    );

  function solve(a: number, b: number, rest: number) {
    const w = invMass[a] + invMass[b];
    const d = distance(a, b);
    if (w === 0 || d < 1e-9) return;
    const k = (d - rest) / d / w;
    for (let axis = 0; axis < 3; axis++) {
      const gap = pos[b * 3 + axis] - pos[a * 3 + axis];
      pos[a * 3 + axis] += gap * k * invMass[a];
      pos[b * 3 + axis] -= gap * k * invMass[b];
    }
  }

  function followHand(dt: number) {
    const dx = hand.x - pos[clip * 3];
    const dy = hand.y - pos[clip * 3 + 1];
    const dz = hand.z - pos[clip * 3 + 2];
    const far = Math.hypot(dx, dy, dz);
    const k = far > HAND_SPEED * dt ? (HAND_SPEED * dt) / far : 1;
    pos[clip * 3] += dx * k;
    pos[clip * 3 + 1] += dy * k;
    pos[clip * 3 + 2] += dz * k;
  }

  function substep(dt: number) {
    const keep = Math.exp(-AIR * dt);
    const yaw = (pos[right * 3 + 2] - pos[left * 3 + 2]) / size.w;
    for (let i = 1; i < total; i++) {
      if (invMass[i] === 0) continue;
      const push = i === right ? -yaw * FACE_FORWARD : i === left ? yaw * FACE_FORWARD : 0;
      for (let axis = 0; axis < 3; axis++) {
        const j = i * 3 + axis;
        const moved = (pos[j] - prev[j]) * keep;
        prev[j] = pos[j];
        pos[j] += moved + (axis === 1 ? -GRAVITY : axis === 2 ? push : 0) * dt * dt;
      }
    }
    if (held) {
      for (let axis = 0; axis < 3; axis++) prev[clip * 3 + axis] = pos[clip * 3 + axis];
      followHand(dt);
    }
    for (let pass = 0; pass < 2; pass++) for (const [a, b, rest] of links) solve(a, b, rest);
  }

  function readCard() {
    const p = (i: number, axis: number) => pos[i * 3 + axis];
    const x = [0, 1, 2].map((k) => (p(right, k) - p(left, k)) / size.w);
    const mid = [0, 1, 2].map((k) => (p(right, k) + p(left, k)) / 2);
    let y = [0, 1, 2].map((k) => p(clip, k) - mid[k]);
    const xl = Math.hypot(...x) || 1;
    for (let k = 0; k < 3; k++) x[k] /= xl;
    const lean = x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
    y = y.map((v, k) => v - lean * x[k]);
    const yl = Math.hypot(...y) || 1;
    y = y.map((v) => v / yl);
    const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    card.x = (p(clip, 0) + mid[0]) / 2;
    card.y = (p(clip, 1) + mid[1]) / 2;
    card.z = (p(clip, 2) + mid[2]) / 2;
    card.quaternion = quaternionFromAxes(x, y, z);
  }

  return {
    points,
    card,
    grab() {
      held = true;
      invMass[clip] = 0;
      hand.x = pos[clip * 3];
      hand.y = pos[clip * 3 + 1];
      hand.z = pos[clip * 3 + 2];
    },
    move(to) {
      const reach = Math.hypot(to.x, to.y, to.z);
      const k = reach > length * 0.99 ? (length * 0.99) / reach : 1;
      if (Number.isFinite(k)) {
        hand.x = to.x * k;
        hand.y = to.y * k;
        hand.z = to.z * k;
      }
    },
    release() {
      held = false;
      invMass[clip] = 0.5;
    },
    push(v) {
      const dt = 1 / (480 * SUBSTEPS);
      for (const i of [clip, left, right]) {
        prev[i * 3] -= clamp(v.x, -40, 40) * dt;
        prev[i * 3 + 1] -= clamp(v.y, -40, 40) * dt;
        prev[i * 3 + 2] -= clamp(v.z, -40, 40) * dt;
      }
    },
    step(dt) {
      for (let s = 0; s < SUBSTEPS; s++) substep(dt / SUBSTEPS);
      readCard();
    },
    stretch() {
      let worst = 0;
      for (let i = 0; i < clip; i++)
        worst = Math.max(worst, Math.abs(distance(i, i + 1) / segment - 1));
      return worst;
    },
  };
}

/** Rotation whose columns are the unit axes x, y, z. */
function quaternionFromAxes(
  x: number[],
  y: number[],
  z: number[],
): [number, number, number, number] {
  const trace = x[0] + y[1] + z[2];
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1);
    return [(y[2] - z[1]) * s, (z[0] - x[2]) * s, (x[1] - y[0]) * s, 0.25 / s];
  }
  if (x[0] > y[1] && x[0] > z[2]) {
    const s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]);
    return [0.25 * s, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s];
  }
  if (y[1] > z[2]) {
    const s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]);
    return [(y[0] + x[1]) / s, 0.25 * s, (z[1] + y[2]) / s, (z[0] - x[2]) / s];
  }
  const s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]);
  return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, 0.25 * s, (x[1] - y[0]) / s];
}
