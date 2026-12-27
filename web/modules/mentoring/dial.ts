/**
 * The waiting dial, drawn like the scale on a watch that shows how much of its spring is left: an hour of waiting runs
 * clockwise from the lower left to the lower right. Lengths are in the units of a 320 by 320 drawing.
 */
const FROM = 215;
const SWEEP = 290;
const FULL = 60;
export const CENTRE = 160;
export const JEWEL = 16;
const RIM = 134;
const LANE = 36;
const LANES = 3;

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const round = (n: number) => Math.round(n * 100) / 100;
/** How far round the scale a wait has come, from 0 to 1. Longer than an hour stays at the end. */
export const shareOf = (minutes: number) => Math.min(1, Math.max(0, minutes / FULL));
/** Where a share of the scale lies, `r` from the centre. */
export function pointAt(share: number, r = RIM): { x: number; y: number } {
  const a = radians(FROM + share * SWEEP);
  return { x: round(CENTRE + r * Math.sin(a)), y: round(CENTRE - r * Math.cos(a)) };
}
/** The scale between two shares, as an SVG path. */
export function arcPath(from: number, to: number, r = RIM): string {
  const a = pointAt(from, r);
  const b = pointAt(to, r);
  return `M${a.x} ${a.y}A${r} ${r} 0 ${(to - from) * SWEEP > 180 ? 1 : 0} 1 ${b.x} ${b.y}`;
}

/**
 * Sets one jewel for each wait, in the order given. A jewel that would cover an earlier one moves to a lane nearer the
 * centre. When every lane is full, it shares the last.
 */
export function placeJewels(waits: readonly number[]): { x: number; y: number }[] {
  const placed: { x: number; y: number }[] = [];
  for (const minutes of waits) {
    const lanes = Array.from({ length: LANES }, (_, lane) =>
      pointAt(shareOf(minutes), RIM - lane * LANE),
    );
    const free = lanes.find((p) =>
      placed.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= JEWEL * 2 + 2),
    );
    placed.push(free ?? lanes[LANES - 1]);
  }
  return placed;
}
