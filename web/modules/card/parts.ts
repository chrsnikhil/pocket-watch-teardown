import { type Metal, METALS } from "./traits";

/** The watchmaker's parts a card is drawn from: metal, bevels, wheels, jewels and hands. */

export const TAU = Math.PI * 2;

export const circle = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
};
/** Polished metal seen from above: light and dark wedges, like a turned part under a studio lamp. */
export function metalFill(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  m: Metal,
  turn = 0,
): CanvasGradient {
  const g = c.createConicGradient(-2.4 + turn, x, y);
  const stops: [number, string][] = [
    [0, m.hi],
    [0.07, m.mid],
    [0.2, m.lo],
    [0.3, m.mid],
    [0.4, m.hi],
    [0.47, m.mid],
    [0.6, m.lo],
    [0.72, m.dark],
    [0.82, m.lo],
    [0.93, m.mid],
    [1, m.hi],
  ];
  for (const [at, colour] of stops) g.addColorStop(at, colour);
  return g;
}
export function bevel(
  c: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  a: string,
  b: string,
): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  return g;
}
export function ringBevel(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  w: number,
  light: string,
  dark: string,
) {
  circle(c, x, y, r);
  c.lineWidth = w;
  c.strokeStyle = bevel(c, x - r, y - r, x + r, y + r, light, dark);
  c.stroke();
}

export function gearPath(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  teeth: number,
  module: number,
  phase: number,
) {
  const rp = (module * teeth) / 2;
  const ro = rp + module * 0.95;
  const ri = rp - module * 1.15;
  const step = TAU / teeth;
  c.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a = phase + i * step;
    c.lineTo(x + ri * Math.cos(a - step * 0.31), y + ri * Math.sin(a - step * 0.31));
    c.lineTo(x + rp * Math.cos(a - step * 0.235), y + rp * Math.sin(a - step * 0.235));
    c.quadraticCurveTo(
      x + (ro + 1) * Math.cos(a - step * 0.13),
      y + (ro + 1) * Math.sin(a - step * 0.13),
      x + ro * Math.cos(a),
      y + ro * Math.sin(a),
    );
    c.quadraticCurveTo(
      x + (ro + 1) * Math.cos(a + step * 0.13),
      y + (ro + 1) * Math.sin(a + step * 0.13),
      x + rp * Math.cos(a + step * 0.235),
      y + rp * Math.sin(a + step * 0.235),
    );
    c.lineTo(x + ri * Math.cos(a + step * 0.31), y + ri * Math.sin(a + step * 0.31));
  }
  c.closePath();
}
export function gear(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  teeth: number,
  module: number,
  phase: number,
  m: Metal,
  { rim = 34, arms = 0, hub = 40 } = {},
) {
  const rp = (module * teeth) / 2;
  const inner = rp - module * 1.15 - rim;
  c.save();
  const body = () => {
    gearPath(c, x, y, teeth, module, phase);
    if (!arms) {
      c.moveTo(x + inner, y);
      c.arc(x, y, inner, 0, TAU, true);
      return;
    }
    for (let i = 0; i < arms; i++) {
      // the windows between the spokes
      const a0 = phase * 0.999 + (i * TAU) / arms;
      const a1 = a0 + TAU / arms;
      const g0 = 17 / inner;
      const g1 = 17 / (hub + 14);
      c.moveTo(x + inner * Math.cos(a0 + g0), y + inner * Math.sin(a0 + g0));
      c.arc(x, y, inner, a0 + g0, a1 - g0);
      c.lineTo(x + (hub + 14) * Math.cos(a1 - g1), y + (hub + 14) * Math.sin(a1 - g1));
      c.arc(x, y, hub + 14, a1 - g1, a0 + g1, true);
      c.closePath();
    }
  };
  c.shadowColor = "rgba(0,0,0,.75)";
  c.shadowBlur = 26;
  c.shadowOffsetX = 8;
  c.shadowOffsetY = 14;
  body();
  c.fillStyle = metalFill(c, x, y, m);
  c.fill("evenodd");
  c.shadowColor = "transparent";
  c.save();
  body();
  c.clip("evenodd"); // circular graining
  for (let r = hub; r < rp + module; r += 2.6) {
    circle(c, x, y, r);
    c.lineWidth = 0.8;
    c.strokeStyle = (r | 0) % 2 ? "rgba(255,255,255,.10)" : "rgba(0,0,0,.14)";
    c.stroke();
  }
  c.restore();
  body();
  c.lineWidth = 2.2;
  c.strokeStyle = bevel(
    c,
    x - rp,
    y - rp,
    x + rp,
    y + rp,
    "rgba(255,255,255,.75)",
    "rgba(0,0,0,.65)",
  );
  c.stroke();
  if (arms) {
    circle(c, x, y, hub * 0.62);
    c.fillStyle = metalFill(c, x, y, METALS[2], 1);
    c.fill();
    jewel(c, x, y, hub * 0.34);
  }
  c.restore();
}
export function jewel(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
  g.addColorStop(0, "#ff9aa8");
  g.addColorStop(0.28, "#e3203f");
  g.addColorStop(0.75, "#8c0a20");
  g.addColorStop(1, "#3d020c");
  circle(c, x, y, r);
  c.fillStyle = g;
  c.fill();
  c.beginPath();
  c.ellipse(x - r * 0.34, y - r * 0.42, r * 0.26, r * 0.15, -0.7, 0, TAU);
  c.fillStyle = "rgba(255,255,255,.92)";
  c.fill();
  c.beginPath();
  c.arc(x, y, r * 0.72, 0.35, 1.5);
  c.lineWidth = r * 0.09;
  c.strokeStyle = "rgba(255,190,200,.55)";
  c.stroke();
}
/** A pupil: a dark garnet that glows ruby at its lower edge, with two catch-lights so it looks alive. */
export function pupil(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const g = c.createRadialGradient(x + r * 0.2, y + r * 0.45, r * 0.05, x, y, r);
  g.addColorStop(0, "#c81f3c");
  g.addColorStop(0.42, "#560817");
  g.addColorStop(0.8, "#16040a");
  g.addColorStop(1, "#070204");
  circle(c, x, y, r);
  c.fillStyle = g;
  c.fill();
  c.beginPath();
  c.ellipse(x - r * 0.34, y - r * 0.38, r * 0.32, r * 0.25, -0.6, 0, TAU);
  c.fillStyle = "rgba(255,255,255,.96)";
  c.fill();
  circle(c, x + r * 0.36, y + r * 0.34, r * 0.12);
  c.fillStyle = "rgba(255,225,228,.85)";
  c.fill();
}
/** A Breguet hand (tapered, with an open moon near the tip) lying along +x from the origin. */
export function breguet(
  c: CanvasRenderingContext2D,
  len: number,
  w: number,
  colour: string | CanvasGradient,
) {
  c.beginPath();
  c.moveTo(0, -w);
  c.lineTo(len * 0.62, -w * 0.45);
  c.lineTo(len * 0.62, w * 0.45);
  c.lineTo(0, w);
  c.arc(0, 0, w, Math.PI / 2, -Math.PI / 2);
  c.closePath();
  const mr = w * 1.5;
  c.moveTo(len * 0.62 + mr * 2, 0);
  c.arc(len * 0.62 + mr, 0, mr, 0, TAU);
  c.moveTo(len * 0.62 + mr * 1.75, 0);
  c.arc(len * 0.62 + mr * 1.12, 0, mr * 0.62, 0, TAU, true);
  c.moveTo(len * 0.62 + mr * 1.9, -w * 0.45);
  c.lineTo(len, 0);
  c.lineTo(len * 0.62 + mr * 1.9, w * 0.45);
  c.closePath();
  c.fillStyle = colour;
  c.fill();
}
