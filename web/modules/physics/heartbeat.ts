/** The five waves of a heartbeat: angle in the beat, height, width. From McSharry and others, "A dynamical model for generating synthetic electrocardiogram signals", 2003. */
const WAVES = [
  [-70, 1.2, 0.25],
  [-15, -5, 0.1],
  [0, 30, 0.1],
  [15, -7.5, 0.1],
  [100, 0.75, 0.4],
].map(([deg, a, b]) => ({ at: (deg * Math.PI) / 180, a, b }));
const TAU = Math.PI * 2;
const wrap = (x: number) => x - TAU * Math.round(x / TAU);

export interface Heart {
  bpm: number;
  /** The electrical trace, about -0.2 to 1. */
  readonly trace: number;
  /** How far the muscle is squeezed, 0 to 1. `late` is a delay in radians of the beat, for a squeeze that travels. */
  squeeze(late?: number): number;
  readonly beats: number;
  step(dt: number): void;
}
export function createHeart(bpm = 72): Heart {
  let phase = -Math.PI;
  let z = 0;
  let beats = 0;
  const heart: Heart = {
    bpm,
    get trace() {
      return z * 24;
    },
    get beats() {
      return beats;
    },
    squeeze(late = 0) {
      const d = wrap(phase - 0.75 - late);
      return Math.exp(-(d * d) / (d < 0 ? 0.09 : 0.5));
    }, // quick to close, slow to open
    step(dt) {
      const w = (TAU * heart.bpm) / 60;
      const next = phase + w * dt;
      let pull = 0;
      for (const { at, a, b } of WAVES) {
        const d = wrap(phase - at);
        pull -= a * d * Math.exp(-(d * d) / (2 * b * b));
      }
      z += (pull * (w / TAU) * 0.35 - z) * dt * 2.2;
      if (phase < 0 && next >= 0) beats++;
      phase = next > Math.PI ? next - TAU : next;
    },
  };
  return heart;
}

const SLOWEST = 40;
const FASTEST = 180;
/** Beats a minute from the moments of the taps, in milliseconds. The middle gap is used, so one slip does not matter. Null until there are three. */
export function pulseFrom(taps: readonly number[]): number | null {
  const gaps = taps
    .slice(1)
    .map((t, i) => t - taps[i])
    .sort((a, b) => a - b);
  if (gaps.length < 2) return null;
  const mid = gaps.length >> 1;
  const gap = gaps.length % 2 ? gaps[mid] : (gaps[mid - 1] + gaps[mid]) / 2;
  return Math.round(Math.min(FASTEST, Math.max(SLOWEST, 60_000 / gap)));
}
