export const BOARD = {
  rows: 10,
  gap: 0.3,
  drop: 0.26,
  pin: 0.032,
  ball: 0.055,
  layer: 0.1,
  most: 160,
} as const;
const GRAVITY = 7;
const BOUNCE = 0.25;
const GRIP = 0.32;
const ROUGH = 0.6;
const STALLED = 0.12;
const AIR = 0.35;
const TOP = 0.42;

export interface Coin {
  x: number;
  y: number;
  vx: number;
  vy: number;
  bin: number;
  rest: { x: number; y: number } | null;
}
/** Coins fall through rows of pins and pile up in bins. Pins are at y = 0, -drop, -2 drop and so on. */
export function createGalton(random: () => number = Math.random) {
  const { rows, gap, drop, pin, ball, layer } = BOARD;
  const bins = rows + 1;
  const floor = -(rows - 1) * drop - 0.34;
  const bottom = floor - 2.05;
  const coins: Coin[] = [];
  const counts = new Array<number>(bins).fill(0);
  let waiting = 0;
  let clock = 0;

  /** The place of the next coin in a bin: two side by side in each layer, each layer a little to one side of the last. */
  const place = (bin: number, n: number) => ({
    x: (bin - rows / 2) * gap + (n % 2 ? 1 : -1) * ball * 1.08 + ((n >> 1) % 2 ? 0.012 : -0.012),
    y: bottom + ball + (n >> 1) * layer,
  });

  function hitPins(c: Coin) {
    const row = Math.round(-c.y / drop);
    if (row < 0 || row >= rows) return;
    const first = -row / 2;
    const i = Math.round(c.x / gap - first);
    if (i < 0 || i > row) return;
    const dx = c.x - (first + i) * gap;
    const dy = c.y + row * drop;
    const d = Math.hypot(dx, dy);
    const reach = pin + ball;
    if (d >= reach || d === 0) return;
    c.x += (dx / d) * (reach - d);
    c.y += (dy / d) * (reach - d);
    // a coin's milled edge never meets a pin quite squarely, which is where the chance comes from
    const a = Math.atan2(dy, dx) + (random() - 0.5) * 2 * ROUGH;
    const nx = Math.cos(a);
    const ny = Math.sin(a);
    const into = c.vx * nx + c.vy * ny;
    if (into >= 0) return;
    const along = (c.vy * nx - c.vx * ny) * GRIP;
    c.vx = -BOUNCE * into * nx - along * ny;
    c.vy = -BOUNCE * into * ny + along * nx;
    if (Math.hypot(c.vx, c.vy) < STALLED) c.vx += random() < 0.5 ? -0.35 : 0.35; // balanced on top of a pin: it has to tip one way
  }
  return {
    coins,
    counts,
    bins,
    bottom,
    floor,
    get landed() {
      return counts.reduce((a, b) => a + b, 0);
    },
    get waiting() {
      return waiting;
    },
    release(n: number) {
      waiting = Math.min(waiting + n, BOARD.most - coins.length);
    },
    clear() {
      coins.length = 0;
      counts.fill(0);
      waiting = 0;
    },
    step(dt: number) {
      clock += dt;
      if (waiting && clock > 0.055) {
        clock = 0;
        waiting--;
        coins.push({ x: (random() - 0.5) * 0.05, y: TOP, vx: 0, vy: 0, bin: -1, rest: null });
      }
      for (const c of coins) {
        if (c.rest) {
          const k = 1 - Math.exp(-26 * dt);
          c.x += (c.rest.x - c.x) * k;
          c.y += (c.rest.y - c.y) * k;
          continue;
        }
        c.vy -= GRAVITY * dt;
        const slow = Math.exp(-AIR * dt);
        c.vx *= slow;
        c.vy *= slow;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        if (c.bin < 0) {
          hitPins(c);
          if (c.y < floor) c.bin = Math.max(0, Math.min(rows, Math.round(c.x / gap + rows / 2)));
        } else {
          const middle = (c.bin - rows / 2) * gap;
          const side = gap / 2 - ball - 0.01;
          if (Math.abs(c.x - middle) > side) {
            c.x = middle + Math.sign(c.x - middle) * side;
            c.vx *= -BOUNCE;
          }
          const spot = place(c.bin, counts[c.bin]);
          if (c.y <= spot.y) {
            c.rest = spot;
            counts[c.bin]++;
          }
        }
      }
    },
  };
}
/** The share of coins each bin gets in the long run: ten fair turns left or right. */
export function binomial(rows: number): number[] {
  const share = [1];
  for (let r = 0; r < rows; r++) {
    for (let i = share.length; i >= 0; i--) share[i] = ((share[i] ?? 0) + (share[i - 1] ?? 0)) / 2;
  }
  return share;
}
