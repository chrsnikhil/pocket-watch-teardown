/** The turn between one seed and the next that never lines seeds up, in degrees: 360 divided by the golden ratio, twice. */
export const GOLDEN_ANGLE = 180 * (3 - Math.sqrt(5));

/** Vogel's formula for a sunflower: seed n sits n turns round, at a distance that gives every seed the same room. */
export function seedAt(
  n: number,
  degrees: number,
  spread: number,
): { x: number; y: number; r: number } {
  const r = spread * Math.sqrt(n + 0.5);
  const a = (n * degrees * Math.PI) / 180;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r, r };
}
