export type Quality = "high" | "balanced" | "still";

export interface Device {
  webgl2: boolean;
  reducedMotion: boolean;
  saveData: boolean;
  cores: number;
  memory?: number;
}

export function pickQuality(d: Device): Quality {
  if (!d.webgl2 || d.reducedMotion || d.saveData) return "still";
  return d.cores <= 4 || (d.memory ?? 8) <= 4 ? "balanced" : "high";
}

export function readDevice(): Device {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  return {
    webgl2: typeof WebGL2RenderingContext !== "undefined",
    reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
    saveData: nav.connection?.saveData ?? false,
    cores: nav.hardwareConcurrency || 4,
    memory: nav.deviceMemory,
  };
}

/**
 * Chooses the drawing resolution from measured frame times. A steady frame rate cap, such as the 30 fps a phone
 * uses to save battery, is not slowness: resolution only drops when frames are uneven or cost too much.
 */
export function createResolutionGovernor({ min = 0.6, window = 45 } = {}) {
  let scale = 1;
  const gaps: number[] = [];
  return {
    get scale() {
      return scale;
    },
    /** Returns true when the scale changed. */
    sample(gapMs: number): boolean {
      if (gapMs > 250) {
        gaps.length = 0;
        return false;
      } // the tab was hidden or busy elsewhere
      gaps.push(gapMs);
      if (gaps.length < window) return false;
      const sorted = [...gaps].sort((a, b) => a - b);
      const typical = sorted[sorted.length >> 1];
      const uneven = gaps.filter((g) => g > typical * 1.45).length / gaps.length;
      const steadyCap = typical > 30 && typical < 35 && uneven < 0.05;
      gaps.length = 0;
      const next =
        (typical > 20 && !steadyCap) || uneven > 0.12
          ? Math.max(min, scale - 0.1)
          : uneven < 0.03
            ? Math.min(1, scale + 0.05)
            : scale;
      const changed = Math.abs(next - scale) > 1e-6;
      scale = next;
      return changed;
    },
  };
}
