/** Tooth counts of the ETA 6497-1. They must match blender/build_watch.py. */
export const TEETH = {
  barrel: 84,
  centerPinion: 12,
  center: 80,
  thirdPinion: 10,
  third: 75,
  fourthPinion: 10,
  fourth: 80,
  escapePinion: 8,
  escape: 15,
} as const;

export type Wheel = "escape" | "fourth" | "third" | "center" | "barrel";

/** Wheel angles in radians after a number of beats. The escape wheel moves half a tooth each beat. */
export function trainAngles(beats: number): Record<Wheel, number> {
  const escape = (-beats * Math.PI) / TEETH.escape;
  const fourth = (-escape * TEETH.escapePinion) / TEETH.fourth;
  const third = (-fourth * TEETH.fourthPinion) / TEETH.third;
  const center = (-third * TEETH.thirdPinion) / TEETH.center;
  const barrel = (-center * TEETH.centerPinion) / TEETH.barrel;
  return { escape, fourth, third, center, barrel };
}
