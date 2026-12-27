/** The order of the flaps on every drum. A drum turns one way only, so going back means going round. */
export const DRUM = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,!?&+-/:";
export const flapsBetween = (from: string, to: string) =>
  (DRUM.indexOf(to) - DRUM.indexOf(from) + DRUM.length) % DRUM.length;

/** Splits words over the rows of a board without breaking one that fits, in the middle of each row. Letters the drum lacks become spaces. */
export function layOut(text: string, rows: number, columns: number): string[] {
  const words = [...text.normalize("NFKD").toUpperCase()]
    .filter((c) => !/\p{M}/u.test(c))
    .map((c) => (DRUM.includes(c) ? c : " "))
    .join("")
    .split(/\s+/)
    .filter(Boolean);
  const lines: string[] = [""];
  for (let word of words) {
    while (word) {
      const line = lines[lines.length - 1];
      const room = columns - line.length - (line ? 1 : 0);
      if (word.length <= room) {
        lines[lines.length - 1] = line ? `${line} ${word}` : word;
        break;
      }
      if (line) {
        lines.push("");
        continue;
      }
      lines[lines.length - 1] = word.slice(0, columns);
      word = word.slice(columns);
      if (word) lines.push("");
    }
  }
  const shown = lines.slice(0, rows);
  const above = (rows - shown.length) >> 1;
  return Array.from({ length: rows }, (_, r) => {
    const line = shown[r - above] ?? "";
    const left = (columns - line.length) >> 1;
    return line.padStart(line.length + left).padEnd(columns);
  });
}

const STEPS = 64;
/** A flap let go at the top falls about its hinge like a door laid on its side: slowly at first, then fast. Angle by share of the time taken, 0 to pi. */
const FALL = (() => {
  const path: number[] = [];
  let angle = 0.12;
  let velocity = 0;
  while (angle < Math.PI) {
    path.push(angle);
    velocity += Math.sin(angle) * 0.002 + 0.0006;
    angle += velocity * 0.02;
  }
  return Array.from({ length: STEPS + 1 }, (_, i) =>
    i === 0 ? 0 : i === STEPS ? Math.PI : path[Math.round((i / STEPS) * (path.length - 1))],
  );
})();
export function fallen(share: number): number {
  const x = Math.min(1, Math.max(0, share)) * STEPS;
  const i = Math.min(STEPS - 1, Math.floor(x));
  return FALL[i] + (FALL[i + 1] - FALL[i]) * (x - i);
}
