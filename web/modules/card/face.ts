import type { CardPerson } from "./person";
import { bevel, breguet, circle, metalFill, pupil, ringBevel, TAU } from "./parts";
import { type Metal, METALS, TRACK_COLOURS, type Traits } from "./traits";

/** What every part of a face needs to know about the student it belongs to. */
interface Face {
  colours: (typeof TRACK_COLOURS)[CardPerson["track"]];
  metal: Metal;
  traits: Traits;
  /** The one track with a pale dial, which needs dark print. */
  light: boolean;
}
type Side = -1 | 1;

const R = 238;
const EYE = 61;

/** The coloured dial, cut with this student's own pattern. */
function enamel(c: CanvasRenderingContext2D, { colours: k, traits: t, light }: Face) {
  const g = c.createRadialGradient(-70, -90, 20, 0, 0, R);
  g.addColorStop(0, k.base);
  g.addColorStop(1, k.deep);
  circle(c, 0, 0, R);
  c.fillStyle = g;
  c.fill();
  // engine turning: this student's own pattern
  c.save();
  circle(c, 0, 0, 184);
  c.clip();
  for (let i = 0, r = 10; r < 214; i++, r += t.pitch) {
    const amp = t.wave * Math.min(1, r / 70);
    const tw = i * t.twist;
    const cuts: [number, string][] = [
      [-0.9, light ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.34)"],
      [0.9, light ? "rgba(120,96,56,.42)" : "rgba(0,0,0,.42)"],
    ];
    for (const [o, col] of cuts) {
      c.beginPath();
      for (let j = 0; j <= 240; j++) {
        const a = (j / 240) * TAU;
        const q =
          r +
          amp * Math.cos(t.lobes * a + tw) +
          amp * 0.35 * Math.cos(t.lobes * t.second * a - tw * 1.7);
        c.lineTo(q * Math.cos(a) + o, q * Math.sin(a) + o);
      }
      c.closePath();
      c.lineWidth = 1.5;
      c.strokeStyle = col;
      c.stroke();
    }
  }
  c.globalCompositeOperation = "soft-light"; // the flash of light that travels round a turned dial
  const f = c.createConicGradient(-2.2, 0, 0);
  const flash: [number, string][] = [
    [0, "#fff"],
    [0.1, "#888"],
    [0.24, "#111"],
    [0.36, "#777"],
    [0.5, "#fff"],
    [0.6, "#888"],
    [0.76, "#111"],
    [0.9, "#999"],
    [1, "#fff"],
  ];
  for (const [at, tone] of flash) f.addColorStop(at, tone);
  c.fillStyle = f;
  c.globalAlpha = light ? 0.45 : 0.8;
  c.fillRect(-R, -R, 2 * R, 2 * R);
  c.restore();
}

/** The outer ring with its sixty marks. */
function chapterRing(c: CanvasRenderingContext2D, { colours: k, metal: m, light }: Face) {
  c.beginPath();
  c.arc(0, 0, R, 0, TAU);
  c.arc(0, 0, 186, 0, TAU, true);
  c.fillStyle = light ? "#f7f1e4" : k.deep;
  c.globalAlpha = 0.94;
  c.fill("evenodd");
  c.globalAlpha = 1;
  ringBevel(c, 0, 0, 186, 3, "rgba(0,0,0,.6)", m.hi);
  c.strokeStyle = k.print;
  c.fillStyle = k.print;
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * TAU;
    const big = i % 5 === 0;
    c.beginPath();
    c.moveTo(Math.cos(a) * (big ? 224 : 227), Math.sin(a) * (big ? 224 : 227));
    c.lineTo(Math.cos(a) * 233, Math.sin(a) * 233);
    c.lineWidth = big ? 3 : 1.3;
    c.stroke();
  }
}

const ROM = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
/** Batons, Roman or Arabic numerals. */
function numerals(c: CanvasRenderingContext2D, { colours: k, metal: m, traits: t }: Face) {
  c.textAlign = "center";
  c.textBaseline = "middle";
  for (let i = 0; i < 12; i++) {
    c.save();
    c.rotate((i * TAU) / 12);
    c.translate(0, -205);
    if (t.numerals === "baton") {
      c.beginPath();
      c.roundRect(i % 3 ? -3 : -8, -12, i % 3 ? 6 : 16, 25, 2);
      c.fillStyle = bevel(c, -6, -12, 6, 12, m.hi, m.mid);
      c.fill();
      c.lineWidth = 1.4;
      c.strokeStyle = "rgba(0,0,0,.45)";
      c.stroke();
    } else {
      c.fillStyle = k.print;
      c.font =
        t.numerals === "roman"
          ? '600 29px "Cormorant Garamond", Georgia, serif'
          : '600 25px "Space Grotesk", system-ui, sans-serif';
      if (t.numerals === "arabic") c.rotate((-i * TAU) / 12);
      c.fillText(t.numerals === "roman" ? ROM[i] : String(i || 12), 0, 1);
    }
    c.restore();
  }
}

/** A grin whose teeth are the three event dates. */
function datesMouth(c: CanvasRenderingContext2D, { metal: m }: Face) {
  const w = 58;
  const y = 74;
  [29, 30, 31].forEach((d, i) => {
    c.save();
    c.translate((i - 1) * (w + 3), y + (i === 1 ? 8 : 0));
    c.rotate((1 - i) * 0.13);
    c.beginPath();
    c.roundRect(-w / 2 - 4, -26, w + 8, 52, 9);
    c.fillStyle = metalFill(c, 0, 0, m);
    c.fill();
    c.beginPath();
    c.roundRect(-w / 2, -22, w, 44, 5);
    c.fillStyle = "#f8f3e8";
    c.fill();
    const s = c.createLinearGradient(0, -22, 0, 2);
    s.addColorStop(0, "rgba(0,0,0,.42)");
    s.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = s;
    c.fill();
    c.fillStyle = d === 31 ? "#b3261e" : "#1b1815";
    c.font = '700 33px "Space Grotesk", system-ui, sans-serif';
    c.fillText(String(d), 0, 3);
    c.restore();
  });
}

/** A smile made of a power-reserve gauge. */
function smileMouth(c: CanvasRenderingContext2D, { metal: m, light }: Face) {
  c.beginPath();
  c.arc(0, 6, 108, 0.17 * Math.PI, 0.83 * Math.PI);
  c.lineCap = "round";
  c.lineWidth = 40;
  c.strokeStyle = metalFill(c, 0, 6, m);
  c.stroke();
  c.lineWidth = 32;
  c.strokeStyle = light ? "#e9dfc9" : "#0f0d0c";
  c.stroke();
  for (let i = 0; i <= 12; i++) {
    const a = (0.17 + (i / 12) * 0.66) * Math.PI;
    c.beginPath();
    c.moveTo(Math.cos(a) * 100, 6 + Math.sin(a) * 100);
    c.lineTo(Math.cos(a) * (i % 3 ? 113 : 119), 6 + Math.sin(a) * (i % 3 ? 113 : 119));
    c.lineWidth = i % 3 ? 2 : 4;
    c.strokeStyle = i > 9 ? "#e8465a" : light ? "#1b1815" : "#f4efe4";
    c.stroke();
  }
}

/** A moon-phase window, wide open. */
function moonMouth(c: CanvasRenderingContext2D, { metal: m }: Face) {
  c.beginPath();
  c.moveTo(-78, 52);
  c.quadraticCurveTo(0, 74, 78, 52);
  c.bezierCurveTo(76, 128, 34, 142, 0, 142);
  c.bezierCurveTo(-34, 142, -76, 128, -78, 52);
  c.closePath();
  c.lineJoin = "round";
  c.lineWidth = 11;
  c.strokeStyle = metalFill(c, 0, 90, m);
  c.stroke();
  c.save();
  c.clip();
  const n = c.createLinearGradient(0, 50, 0, 142);
  n.addColorStop(0, "#070d26");
  n.addColorStop(1, "#1d3a86");
  c.fillStyle = n;
  c.fillRect(-90, 40, 180, 110);
  c.fillStyle = "#ffe7a8";
  [
    [-46, 84, 2.4],
    [-28, 106, 1.8],
    [44, 80, 2.2],
    [36, 112, 1.6],
    [-54, 68, 1.5],
    [14, 76, 1.6],
  ].forEach(([x, y, r]) => {
    circle(c, x, y, r);
    c.fill();
  });
  circle(c, 2, 126, 30);
  c.fillStyle = metalFill(c, 2, 126, METALS[0]);
  c.fill();
  c.restore();
}

const MOUTHS = { dates: datesMouth, smile: smileMouth, moon: moonMouth };

/** A small sub-dial in a metal ring. */
function socket(c: CanvasRenderingContext2D, { metal: m }: Face) {
  c.shadowColor = "rgba(0,0,0,.55)";
  c.shadowBlur = 10;
  c.shadowOffsetY = 4;
  circle(c, 0, 0, EYE + 6);
  c.fillStyle = metalFill(c, 0, 0, m);
  c.fill();
  c.shadowColor = "transparent";
  const e = c.createRadialGradient(-10, -14, 4, 0, 0, EYE);
  e.addColorStop(0, "#fffdf6");
  e.addColorStop(1, "#ddd2bb");
  circle(c, 0, 0, EYE);
  c.fillStyle = e;
  c.fill();
  for (let q = 8; q < EYE; q += 3) {
    circle(c, 0, 0, q);
    c.lineWidth = 0.7;
    c.strokeStyle = "rgba(90,70,40,.16)";
    c.stroke();
  }
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    c.beginPath();
    c.moveTo(Math.cos(a) * (i % 6 ? 53 : 48), Math.sin(a) * (i % 6 ? 53 : 48));
    c.lineTo(Math.cos(a) * 58, Math.sin(a) * 58);
    c.lineWidth = i % 6 ? 1.3 : 2.6;
    c.strokeStyle = "#2a241d";
    c.stroke();
  }
}

/** A closed eye: the lid is a piece of the dial. */
function winkingEye(c: CanvasRenderingContext2D, { colours: k, metal: m, light }: Face) {
  circle(c, 0, 0, EYE);
  c.fillStyle = bevel(c, -EYE, -EYE, EYE, EYE, k.base, k.deep);
  c.fill();
  c.beginPath();
  c.arc(0, -16, 42, 0.16 * Math.PI, 0.84 * Math.PI);
  c.lineWidth = 9;
  c.lineCap = "round";
  c.strokeStyle = light ? "#1b1815" : m.hi;
  c.stroke();
}

/** A ruby pupil in a gold setting, under a little shade. */
function openEye(c: CanvasRenderingContext2D, face: Face, gaze?: number) {
  const gx = gaze == null ? 0 : Math.cos(gaze) * 14;
  const gy = gaze == null ? 3 : Math.sin(gaze) * 14 + 2;
  circle(c, gx, gy, 36);
  c.fillStyle = metalFill(c, gx, gy, METALS[0]);
  c.fill();
  pupil(c, gx, gy, 31);
  if (face.traits.eyes === "sleepy") heavyLid(c, face);
  const q = c.createLinearGradient(0, -EYE, 0, 0);
  q.addColorStop(0, "rgba(0,0,0,.34)");
  q.addColorStop(1, "rgba(0,0,0,0)");
  circle(c, 0, 0, EYE);
  c.fillStyle = q;
  c.fill();
}

/** A lid that covers the upper part of a sleepy eye. */
function heavyLid(c: CanvasRenderingContext2D, { colours: k, metal: m, light }: Face) {
  c.save();
  circle(c, 0, 0, EYE);
  c.clip();
  c.beginPath();
  c.rect(-EYE, -EYE, 2 * EYE, EYE * 0.86);
  c.fillStyle = bevel(c, 0, -EYE, 0, 0, k.base, k.deep);
  c.fill();
  c.beginPath();
  c.moveTo(-EYE, -EYE * 0.14);
  c.lineTo(EYE, -EYE * 0.14);
  c.lineWidth = 5;
  c.strokeStyle = light ? "#8d7c58" : m.hi;
  c.stroke();
  c.restore();
}

/** A watchmaker's loupe. */
function loupe(c: CanvasRenderingContext2D, { metal: m }: Face) {
  circle(c, 0, 0, EYE + 16);
  c.lineWidth = 19;
  c.strokeStyle = metalFill(c, 0, 0, {
    hi: "#8b8f94",
    mid: "#33363a",
    lo: "#191b1d",
    dark: "#070808",
  });
  c.stroke();
  ringBevel(c, 0, 0, EYE + 25, 3, m.hi, m.lo);
  ringBevel(c, 0, 0, EYE + 7, 3, m.lo, m.hi);
  c.beginPath();
  c.ellipse(-20, -26, 24, 11, -0.7, 0, TAU);
  c.fillStyle = "rgba(255,255,255,.42)";
  c.fill();
}

/** A brow: a blued or gold Breguet hand. */
function brow(c: CanvasRenderingContext2D, side: Side, { metal: m, traits: t, light }: Face) {
  c.save();
  c.translate(side * 34, -114 - t.browLift + 8);
  c.scale(side, 1);
  c.rotate(-t.brow);
  c.shadowColor = "rgba(0,0,0,.6)";
  c.shadowBlur = 6;
  c.shadowOffsetY = 4;
  breguet(c, 104, 7, light ? "#1f3f93" : bevel(c, 0, -8, 0, 8, m.hi, m.mid));
  c.restore();
}

/** One eye with everything around it. */
function eye(c: CanvasRenderingContext2D, side: Side, face: Face, gaze?: number) {
  const { eyes } = face.traits;
  const magnified = eyes === "loupe" && side === 1;
  c.save();
  c.translate(side * 80, -30);
  socket(c, face);
  if (eyes === "wink" && side === 1) winkingEye(c, face);
  else openEye(c, face, gaze);
  ringBevel(c, 0, 0, EYE + 6, 2, "rgba(255,255,255,.8)", "rgba(0,0,0,.6)");
  ringBevel(c, 0, 0, EYE, 2.4, "rgba(0,0,0,.7)", "rgba(255,255,255,.6)");
  if (magnified) loupe(c, face);
  c.restore();
  if (!magnified) brow(c, side, face);
}

/** The centre jewel, where the hands would sit. */
function nose(c: CanvasRenderingContext2D, { metal: m }: Face) {
  circle(c, 0, 14, 19);
  c.fillStyle = metalFill(c, 0, 14, m);
  c.fill();
  ringBevel(c, 0, 14, 19, 2, "rgba(255,255,255,.8)", "rgba(0,0,0,.6)");
  circle(c, 0, 14, 9);
  c.fillStyle = metalFill(c, 0, 14, METALS[2], 1.4);
  c.fill();
}

/** Light on the glass over the dial. */
function crystal(c: CanvasRenderingContext2D) {
  c.save();
  circle(c, 0, 0, R);
  c.clip();
  c.beginPath();
  c.ellipse(-96, -150, 170, 82, -0.62, 0, TAU);
  const s = c.createLinearGradient(-200, -230, -20, -60);
  s.addColorStop(0, "rgba(255,255,255,.26)");
  s.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = s;
  c.fill();
  c.restore();
}

/** The face on the watch, drawn from the back to the front around (0, 0). */
export function drawFace(c: CanvasRenderingContext2D, person: CardPerson, traits: Traits) {
  const face: Face = {
    colours: TRACK_COLOURS[person.track],
    metal: traits.metal,
    traits,
    light: person.track === "Student Innovation",
  };
  c.save();
  enamel(c, face);
  chapterRing(c, face);
  numerals(c, face);
  MOUTHS[traits.mouth](c, face);
  eye(c, -1, face, person.gaze);
  eye(c, 1, face, person.gaze);
  nose(c, face);
  crystal(c);
  c.restore();
}
