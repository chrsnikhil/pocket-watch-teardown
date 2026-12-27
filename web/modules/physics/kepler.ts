/** Real periods in years and real eccentricities. Distances on the orrery are drawn closer together than in the sky. */
export const PLANETS = [
  { name: "Mercury", years: 0.2408, e: 0.2056 },
  { name: "Venus", years: 0.6152, e: 0.0068 },
  { name: "Earth", years: 1, e: 0.0167 },
  { name: "Mars", years: 1.8808, e: 0.0934 },
  { name: "Jupiter", years: 11.862, e: 0.0489 },
  { name: "Saturn", years: 29.457, e: 0.0565 },
] as const;

/** Solves Kepler's equation M = E - e sin E by Newton's method. */
export function eccentricAnomaly(mean: number, e: number): number {
  let E = mean + e * Math.sin(mean);
  for (let i = 0; i < 4; i++) E -= (E - e * Math.sin(E) - mean) / (1 - e * Math.cos(E));
  return E;
}
/** Where a planet is after `turns` of its year, on an ellipse with the sun at one focus. It moves fastest when nearest. */
export function orbitAt(turns: number, a: number, e: number): { x: number; y: number } {
  const E = eccentricAnomaly((turns % 1) * Math.PI * 2, e);
  return { x: a * (Math.cos(E) - e), y: a * Math.sqrt(1 - e * e) * Math.sin(E) };
}
