export const WINDER = { width: 360, height: 400 } as const;
export const CROWN = { x: 180, y: 46, width: 148, height: 68 } as const;

const TAU = Math.PI * 2;
const CX = 180;
const CY = 246;
const R = 146;
const GOLD = "#e2b56a";
const ROPES = 34;
const STUDIO = { light: GOLD, spring: "#6f8fd0", core: "#171513", shine: 0 };
const LUME = { light: "#8effc4", spring: "#46c98c", core: "#000", shine: 18 };

/** The watch from the back: crown on top, mainspring gauge round the edge, balance and hairspring inside. */
export function drawWinder(
  c: CanvasRenderingContext2D,
  s: { crown: number; wind: number; theta: number; dark?: boolean },
) {
  const { light, spring, core, shine } = s.dark ? LUME : STUDIO;
  const lit = (on: boolean) => {
    c.shadowColor = light;
    c.shadowBlur = on ? shine : 0;
  };
  c.clearRect(0, 0, WINDER.width, WINDER.height);
  const metal = c.createLinearGradient(CROWN.x - CROWN.width / 2, 0, CROWN.x + CROWN.width / 2, 0);
  for (const [at, tone] of [
    [0, "#2f1e0a"],
    [0.12, "#7d5521"],
    [0.36, "#fff3d0"],
    [0.55, GOLD],
    [0.85, "#7d5521"],
    [1, "#2f1e0a"],
  ] as const)
    metal.addColorStop(at, tone);

  c.fillStyle = metal;
  c.fillRect(CX - 24, 70, 48, 40); // stem
  c.beginPath();
  c.roundRect(CROWN.x - CROWN.width / 2, CROWN.y - CROWN.height / 2, CROWN.width, CROWN.height, 12);
  c.fill();
  c.save();
  c.clip(); // its grooves, seen side on, turn with the crown
  for (let i = 0; i < ROPES; i++) {
    const a = (i / ROPES) * TAU + s.crown;
    const facing = Math.cos(a);
    if (facing <= 0) continue;
    c.globalAlpha = 0.25 + 0.55 * facing;
    c.strokeStyle = "#2a1b08";
    c.lineWidth = 0.8 + 4.2 * facing;
    const x = CROWN.x + (Math.sin(a) * CROWN.width) / 2;
    c.beginPath();
    c.moveTo(x, CROWN.y - 27);
    c.lineTo(x, CROWN.y + 27);
    c.stroke();
  }
  c.restore();

  const rim = c.createLinearGradient(CX - R, CY - R, CX + R, CY + R);
  rim.addColorStop(0, "#fff3d0");
  rim.addColorStop(0.4, "#b98a45");
  rim.addColorStop(1, "#3a270e");
  circle(c, R);
  c.fillStyle = rim;
  c.fill();
  circle(c, R - 9);
  c.fillStyle = core;
  c.fill();

  c.lineCap = "round";
  c.lineWidth = 8; // mainspring gauge
  const from = 0.75 * Math.PI;
  const sweep = 1.5 * Math.PI;
  c.beginPath();
  c.arc(CX, CY, R - 24, from, from + sweep);
  c.strokeStyle = "#35302b";
  c.stroke();
  if (s.wind > 0.004) {
    c.beginPath();
    c.arc(CX, CY, R - 24, from, from + sweep * s.wind);
    c.strokeStyle = light;
    lit(true);
    c.stroke();
    lit(false);
  }

  c.save();
  c.translate(CX, CY);
  c.beginPath();
  c.lineWidth = 1.5;
  c.strokeStyle = spring; // hairspring: inner end turns with the balance
  const coils = 9;
  const steps = 420;
  const breath = 0.045 * s.theta;
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    const a = k * coils * TAU + s.theta * (1 - k);
    const r = (9 + 49 * k) * (1 + breath * Math.sin(Math.PI * k) * 0.35);
    if (i) c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.stroke();
  c.rotate(s.theta);
  c.strokeStyle = "#cfa257";
  c.lineWidth = 9;
  c.beginPath();
  c.arc(0, 0, 88, 0, TAU);
  c.stroke();
  c.lineWidth = 7;
  c.beginPath();
  c.moveTo(-86, 0);
  c.lineTo(-12, 0);
  c.moveTo(12, 0);
  c.lineTo(86, 0);
  c.stroke();
  lit(!!s.dark);
  c.fillStyle = s.dark ? light : "#fff3d0";
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * TAU;
    c.beginPath();
    c.arc(Math.cos(a) * 95, Math.sin(a) * 95, 4, 0, TAU);
    c.fill();
  }
  c.fillStyle = light;
  c.beginPath();
  c.arc(0, 0, 13, 0, TAU);
  c.fill();
  c.fillStyle = "#b51f38";
  c.beginPath();
  c.arc(0, 0, 7, 0, TAU);
  c.fill();
  c.restore();
}
function circle(c: CanvasRenderingContext2D, r: number) {
  c.beginPath();
  c.arc(CX, CY, r, 0, TAU);
}
