import type { TrackName } from "@/modules/event/config";

export interface Metal {
  hi: string;
  mid: string;
  lo: string;
  dark: string;
}
export const METALS: readonly Metal[] = [
  { hi: "#fff3d0", mid: "#e2b56a", lo: "#7d5521", dark: "#2f1e0a" }, // yellow gold
  { hi: "#ffe9dc", mid: "#dd9c7c", lo: "#83492f", dark: "#321811" }, // rose gold
  { hi: "#ffffff", mid: "#bfc3c7", lo: "#5d6268", dark: "#1e2124" }, // steel
];

export interface DialColours {
  base: string;
  deep: string;
  print: string;
}
export const TRACK_COLOURS: Record<TrackName, DialColours> = {
  "EdTech & Smart Learning": { base: "#1d4a94", deep: "#0b1f45", print: "#f4efe4" },
  "HealthTech & Wellness": { base: "#12776f", deep: "#07322f", print: "#f4efe4" },
  "FinTech & Personal Finance": { base: "#8a2138", deep: "#3a0a15", print: "#f6eadf" },
  "E-Commerce & Local Commerce": { base: "#b8541f", deep: "#4e1d08", print: "#fbeedd" },
  "Productivity & Developer Tools": { base: "#6a3cb8", deep: "#2a1254", print: "#f1e9ff" },
  "Sustainability & Green Tech": { base: "#3d7a35", deep: "#153312", print: "#f1f3df" },
  "Student Innovation": { base: "#f3ecdc", deep: "#cfc3a8", print: "#1b1815" },
};

export const EYES = ["round", "sleepy", "wink", "loupe"] as const;
export const MOUTHS = ["dates", "smile", "moon"] as const;
export const NUMERALS = ["roman", "arabic", "baton"] as const;

/** The part of the face a student may choose. Everything else comes from their name and team. */
export interface Look {
  eyes: (typeof EYES)[number];
  mouth: (typeof MOUTHS)[number];
  numerals: (typeof NUMERALS)[number];
}

export interface Traits extends Look {
  metal: Metal;
  /** Engine turning: waves round the dial, their height, drift per ring, ring spacing and second harmonic. */
  lobes: number;
  wave: number;
  twist: number;
  pitch: number;
  second: number;
  brow: number;
  browLift: number;
  serial: number;
}

/** A small seeded random generator, so the same text always gives the same card on every device. */
function randomFrom(text: string): () => number {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const tidy = (s: string) => s.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();

export function traits({
  name,
  team,
  look,
}: {
  name: string;
  team: string;
  look?: Partial<Look>;
}): Traits {
  const r = randomFrom(`${tidy(name)}|${tidy(team)}`);
  const ofTeam = randomFrom(`team|${tidy(team)}`);
  const pick = <T>(list: readonly T[], random = r) => list[Math.floor(random() * list.length)];
  return {
    metal: pick(METALS, ofTeam),
    eyes: pick(EYES),
    mouth: pick(MOUTHS),
    numerals: pick(NUMERALS),
    lobes: 6 + Math.floor(r() * 15),
    wave: 5 + r() * 9,
    twist: (r() - 0.5) * 0.22,
    pitch: 6.2 + r() * 2.4,
    second: 2 + Math.floor(r() * 3),
    brow: -0.24 + r() * 0.4,
    browLift: 2 + r() * 14,
    serial: 100 + Math.floor(r() * 900),
    ...look,
  };
}
