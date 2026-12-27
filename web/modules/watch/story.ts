import { clamp } from "@/modules/physics/mainspring";

/** Where each chapter rests on the teardown timeline. The watch comes apart once, then is rebuilt in reverse. */
export const CHAPTERS = {
  hero: { time: 0, shift: 0.17 },
  tracks: { time: 16300, shift: 0.17 },
  schedule: { time: 12420, shift: -0.17 },
  wind: { time: 6780, shift: 0.25 },
  submit: { time: 4450, shift: -0.21 },
  prizes: { time: 300, shift: 0.17 },
} as const;
export type Chapter = keyof typeof CHAPTERS;

export interface Stop {
  at: number;
  time: number;
  shift: number;
}

const ease = (x: number) => x * x * (3 - 2 * x);

/** Timeline position for a scroll position. Each stop holds for a while, so text can be read while the watch rests. */
export function storyAt(
  scroll: number,
  stops: readonly Stop[],
  hold = 0.22,
): { time: number; shift: number; index: number } {
  if (stops.length === 0) return { time: 0, shift: 0, index: 0 };
  let i = 0;
  while (i < stops.length - 2 && scroll >= stops[i + 1].at) i++;
  const a = stops[i];
  const b = stops[Math.min(i + 1, stops.length - 1)];
  const raw = b.at > a.at ? clamp((scroll - a.at) / (b.at - a.at), 0, 1) : 0;
  const k = ease(clamp((raw - hold) / (1 - 2 * hold), 0, 1));
  return {
    time: a.time + (b.time - a.time) * k,
    shift: a.shift + (b.shift - a.shift) * k,
    index: raw < 0.5 ? i : Math.min(i + 1, stops.length - 1),
  };
}
