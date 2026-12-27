/**
 * A minute repeater tells the time by striking a steel wire that is held at one end. The notes of such a wire are those of a
 * thin beam, clamped at one end and free at the other, which is why it rings like a small bell and not like a string.
 */
const OVERTONES = 6;
/** Where the hammer lands, as a share of the wire's length from its foot. Watchmakers strike near the foot. */
const HAMMER = 0.22;
const RING = 1.5; // seconds until the lowest note has fallen to a third
const SOFTEST = 5200; // the hammer is not infinitely hard, so notes above this many hertz are hardly struck
const ATTACK = 0.002;

/** The shapes a clamped wire can swing in are the roots of cos(b)·cosh(b) = -1. There is one between each two multiples of π. */
export function wireRoots(count = OVERTONES): number[] {
  const f = (b: number) => Math.cos(b) + 1 / Math.cosh(b);
  return Array.from({ length: count }, (_, n) => {
    let [low, high] = [n * Math.PI, (n + 1) * Math.PI];
    for (let i = 0; i < 50; i++) {
      const middle = (low + high) / 2;
      if (Math.sign(f(middle)) === Math.sign(f(low))) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  });
}
/** How far the wire swings at `x` in the shape of root `b`, where its free end swings by 1. */
export function swing(b: number, x: number): number {
  const s = (Math.cosh(b) + Math.cos(b)) / (Math.sinh(b) + Math.sin(b));
  const at = (z: number) => Math.cosh(z) - Math.cos(z) - s * (Math.sinh(z) - Math.sin(z));
  return at(b * x) / 2;
}
export interface Note {
  hertz: number;
  gain: number;
  /** Seconds until it has fallen to a third. */
  ring: number;
}
/** Every note of a wire whose lowest is `hertz`, as the hammer sets them going. A shape is struck as hard as it moves there. */
export function gongNotes(hertz: number): Note[] {
  const roots = wireRoots();
  return roots.map((b) => {
    const pitch = hertz * (b / roots[0]) ** 2;
    return {
      hertz: pitch,
      gain: Math.abs(swing(b, HAMMER)) * Math.exp(-((pitch / SOFTEST) ** 2)),
      ring: RING / (1 + pitch / 1800), // steel loses its high notes first
    };
  });
}
/** One stroke, as sound samples between -1 and 1. */
export function strike(hertz: number, seconds: number, rate: number): Float32Array<ArrayBuffer> {
  const notes = gongNotes(hertz);
  const samples = new Float32Array(Math.floor(seconds * rate));
  let loudest = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    let sum = 0;
    for (const n of notes)
      sum += n.gain * Math.exp(-t / n.ring) * Math.sin(2 * Math.PI * n.hertz * t);
    samples[i] = sum * Math.min(1, t / ATTACK);
    loudest = Math.max(loudest, Math.abs(samples[i]));
  }
  return samples.map((s) => (s / loudest) * 0.9);
}
