export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Torque of a mainspring, 0 to 1, for a wind of 0 to 1: a quick rise, then the long, gently sloping plateau. */
export function torque(wind: number): number {
  const w = clamp(wind, 0, 1);
  const rise = clamp(w / 0.12, 0, 1);
  return rise * rise * (3 - 2 * rise) * (0.82 + 0.18 * w);
}
