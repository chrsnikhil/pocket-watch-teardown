import { EVENT } from "@/modules/event/config";
import { teamId } from "@/modules/teams/code";
import { drawFace } from "./face";
import { circle, gear, metalFill, ringBevel, TAU } from "./parts";
import type { CardPerson } from "./person";
import { type Metal, traits, type Traits } from "./traits";

export const CARD = { width: 1080, height: 1350 } as const;
const W = CARD.width;
const H = CARD.height;
const CX = 540;
const CY = 520;

function background(c: CanvasRenderingContext2D) {
  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#211e1b");
  g.addColorStop(0.5, "#151311");
  g.addColorStop(1, "#0c0b0a");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // Geneva stripes, as on the bridges of the watch
  c.save();
  c.translate(W / 2, H / 2);
  c.rotate(-Math.PI / 6);
  for (let x = -1200; x < 1200; x += 86) {
    const s = c.createLinearGradient(x, 0, x + 86, 0);
    s.addColorStop(0, "rgba(255,240,220,.075)");
    s.addColorStop(0.55, "rgba(255,240,220,.012)");
    s.addColorStop(1, "rgba(0,0,0,.20)");
    c.fillStyle = s;
    c.fillRect(x, -1200, 86, 2400);
  }
  c.restore();
  const v = c.createRadialGradient(CX, CY, 180, CX, CY, 900);
  v.addColorStop(0, "rgba(226,181,106,.10)");
  v.addColorStop(0.5, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,.5)");
  c.fillStyle = v;
  c.fillRect(0, 0, W, H);
}

function crownAndBow(c: CanvasRenderingContext2D, m: Metal) {
  const top = CY - 286;
  // bow
  c.save();
  c.shadowColor = "rgba(0,0,0,.7)";
  c.shadowBlur = 20;
  c.shadowOffsetY = 10;
  c.beginPath();
  c.arc(CX, top - 102, 66, 0.68 * Math.PI, 0.32 * Math.PI);
  c.lineWidth = 19;
  c.lineCap = "round";
  c.strokeStyle = metalFill(c, CX, top - 102, m, 0.6);
  c.stroke();
  c.restore();
  c.beginPath();
  c.arc(CX, top - 102, 70, 1.05 * Math.PI, 1.75 * Math.PI);
  c.lineWidth = 3;
  c.strokeStyle = "rgba(255,255,255,.65)";
  c.stroke();
  const barrel = (x: number, y: number, w: number, h: number, r: number) => {
    const g = c.createLinearGradient(x, 0, x + w, 0);
    const stops: [number, string][] = [
      [0, m.dark],
      [0.16, m.mid],
      [0.3, m.hi],
      [0.5, m.mid],
      [0.78, m.lo],
      [1, m.dark],
    ];
    for (const [at, colour] of stops) g.addColorStop(at, colour);
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = g;
    c.fill();
  };
  barrel(CX - 34, top - 30, 68, 44, 6);
  barrel(CX - 25, top - 44, 50, 18, 3);
  barrel(CX - 45, top - 88, 90, 48, 11);
  for (let i = -8; i <= 8; i++) {
    const x = CX + Math.sin(((i / 8.6) * Math.PI) / 2) * 44;
    c.beginPath();
    c.moveTo(x, top - 84);
    c.lineTo(x, top - 44);
    c.lineWidth = 2.4 * Math.cos(((i / 9) * Math.PI) / 2) + 0.4;
    c.strokeStyle = "rgba(20,10,0,.55)";
    c.stroke();
  }
}

function faceAt(c: CanvasRenderingContext2D, person: CardPerson, t: Traits) {
  c.save();
  c.translate(CX, CY);
  drawFace(c, person, t);
  c.restore();
}

function watchCase(c: CanvasRenderingContext2D, m: Metal) {
  c.save();
  c.shadowColor = "rgba(0,0,0,.8)";
  c.shadowBlur = 40;
  c.shadowOffsetX = 10;
  c.shadowOffsetY = 22;
  circle(c, CX, CY, 288);
  c.fillStyle = metalFill(c, CX, CY, m);
  c.fill();
  c.restore();
  ringBevel(c, CX, CY, 286, 4, "#fff", m.dark);
  ringBevel(c, CX, CY, 272, 2, m.dark, m.hi);
  circle(c, CX, CY, 262);
  c.fillStyle = metalFill(c, CX, CY, m, 2.6);
  c.fill();
  ringBevel(c, CX, CY, 261, 3, m.hi, m.dark);
  circle(c, CX, CY, 244);
  c.fillStyle = "#080706";
  c.fill();
  ringBevel(c, CX, CY, 243, 5, "rgba(0,0,0,.9)", m.mid);
}

const SG = '"Space Grotesk", system-ui, sans-serif';
const CG = '"Cormorant Garamond", Georgia, serif';
const DARK: Metal = { hi: "#8d8983", mid: "#4b4844", lo: "#282624", dark: "#121110" };

function fit(
  c: CanvasRenderingContext2D,
  text: string,
  max: number,
  size: number,
  weight: number,
  family: string,
  style = "",
): number {
  do {
    c.font = `${style}${weight} ${size}px ${family}`;
    if (c.measureText(text).width <= max) break;
    size -= 2;
  } while (size > 20);
  return size;
}

export function drawCard(
  c: CanvasRenderingContext2D,
  p: CardPerson,
  { angle = 0, logo = null }: { angle?: number; logo?: HTMLImageElement | null } = {},
) {
  const t = traits(p);
  const m = t.metal;
  c.save();
  c.beginPath();
  c.rect(0, 0, W, H);
  c.clip();
  background(c);
  // 54 teeth here and 36 on the shared wheel, so neighbouring cards always mesh at the edge
  const size = Math.max(1, p.of);
  const i = p.index;
  const idle = (-angle * 54) / 36;
  if (i > 0)
    gear(c, 0, CY, 36, 12, TAU / 72 + idle, linkMetal(m, p, DARK), { rim: 30, arms: 5, hub: 46 });
  if (i < size - 1)
    gear(c, W, CY, 36, 12, TAU / 72 + idle, linkMetal(m, p, DARK), { rim: 30, arms: 5, hub: 46 });
  gear(c, CX, CY, 54, 12, angle, DARK, { rim: 40 });
  const days = Math.max(0, Math.min(3, p.days));
  if (days) {
    c.save();
    c.beginPath();
    c.moveTo(CX, CY);
    c.arc(CX, CY, 420, -Math.PI / 2, -Math.PI / 2 + (days / 3) * TAU - 0.0001);
    c.closePath();
    c.clip();
    gear(c, CX, CY, 54, 12, angle, m, { rim: 40 });
    c.restore();
  }
  crownAndBow(c, m);
  watchCase(c, m);
  faceAt(c, p, t);

  c.textBaseline = "alphabetic";
  c.textAlign = "left";
  // a quiet floor under the text
  const floor = c.createLinearGradient(0, 830, 0, 960);
  floor.addColorStop(0, "rgba(12,11,10,0)");
  floor.addColorStop(1, "rgba(12,11,10,.86)");
  c.fillStyle = floor;
  c.fillRect(0, 830, W, H - 830);
  c.fillStyle = "#f3efe9";
  c.font = `700 46px ${SG}`;
  c.fillText(EVENT.name, 64, 104);
  c.fillStyle = "#b9b1a7";
  c.font = `500 25px ${SG}`;
  c.fillText("Online web hackathon", 64, 142);
  c.fillText(EVENT.dates, 64, 176);
  if (logo) {
    c.fillStyle = "#fff";
    c.beginPath();
    c.roundRect(W - 64 - 112, 62, 112, 152, 10);
    c.fill();
    c.drawImage(logo, W - 64 - 104, 68, 96, (96 * logo.height) / logo.width);
  }

  c.fillStyle = "#f3efe9";
  fit(c, p.name, W - 128, 104, 600, SG);
  c.fillText(p.name, 60, 992, W - 124);
  c.fillStyle = m.mid;
  const role = p.project ? `Developer, built ${p.project}` : "Developer";
  fit(c, role, W - 128, 58, 500, CG, "italic ");
  c.fillText(role, 62, 1056, W - 126);
  c.fillStyle = "rgba(243,239,233,.22)";
  c.fillRect(64, 1088, W - 128, 1.5);
  const col = (x: number, y: number, label: string, value: string, max: number) => {
    c.fillStyle = "#a39b91";
    c.font = `500 24px ${SG}`;
    c.fillText(label, x, y);
    c.fillStyle = "#f3efe9";
    fit(c, value, max, 34, 600, SG);
    c.fillText(value, x, y + 40, max);
  };
  col(64, 1132, "Team", p.team, 400);
  col(500, 1132, "Track", p.track, 516);
  col(64, 1220, "Year", p.year, 400);
  col(500, 1220, size > 1 ? "Building with" : "Team size", matesLine(c, p.mates, 516), 516);
  c.fillStyle = "#8f8982";
  c.font = `500 21px ${SG}`;
  c.fillText(`${EVENT.host}, ${EVENT.department}`, 64, 1322);
  c.textAlign = "right";
  c.fillText(`${teamId(p.teamNumber)} . ${t.serial} . ${i + 1}`, W - 64, 1322);
  c.restore();
}

/** Full names when they fit at a readable size, otherwise first names. */
function matesLine(c: CanvasRenderingContext2D, mates: readonly string[], max: number): string {
  if (!mates.length) return "Solo";
  const full = mates.join(", ");
  c.font = `600 26px ${SG}`;
  return c.measureText(full).width <= max ? full : mates.map((n) => n.split(" ")[0]).join(", ");
}

/** The linking wheel takes the team's metal once anyone on this card has wound a day. */
function linkMetal(m: Metal, p: CardPerson, dark: Metal): Metal {
  return p.days > 0 ? m : dark;
}

/** The back of the card: every teammate's watch, together. */
export function drawTeamSide(c: CanvasRenderingContext2D, team: readonly CardPerson[]) {
  const first = team[0];
  const m = traits(first).metal;
  c.save();
  c.beginPath();
  c.rect(0, 0, W, H);
  c.clip();
  background(c);
  c.textBaseline = "alphabetic";
  c.textAlign = "center";
  c.fillStyle = "#f3efe9";
  fit(c, first.team, W - 128, 88, 600, SG);
  c.fillText(first.team, CX, 150, W - 128);
  c.fillStyle = m.mid;
  fit(c, first.track, W - 128, 50, 500, CG, "italic ");
  c.fillText(first.track, CX, 218, W - 128);
  const rows = team.length > 2 ? 2 : 1;
  const scale = rows === 2 ? 0.6 : 0.78;
  team.forEach((p, i) => {
    const row = Math.floor(i / 2);
    const alone = i === team.length - 1 && i % 2 === 0;
    const x = alone ? CX : i % 2 ? 790 : 290;
    const y = rows === 2 ? 470 + row * 490 : 660;
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    c.translate(-CX, -CY);
    watchCase(c, m);
    faceAt(c, p, traits(p));
    c.restore();
    c.textBaseline = "alphabetic";
    c.textAlign = "center";
    c.fillStyle = "#f3efe9";
    fit(c, p.name, 440, 38, 600, SG);
    c.fillText(p.name, x, y + 288 * scale + 58, 440);
  });
  c.fillStyle = "#8f8982";
  c.font = `500 21px ${SG}`;
  c.fillText(`${EVENT.name}, ${EVENT.dates}`, CX, 1322);
  c.restore();
}

export const TEAM_PICTURE = { width: 2160, height: 1080 } as const;

/** Every card side by side. The wheels at the edges line up, so the team reads as one gear train. */
export function drawTeamPicture(
  c: CanvasRenderingContext2D,
  team: readonly CardPerson[],
  logo: HTMLImageElement | null = null,
) {
  const { width, height } = TEAM_PICTURE;
  const scale = Math.min((width - 120) / (team.length * W), (height - 200) / H);
  const left = (width - team.length * W * scale) / 2;
  const top = 150 + (height - 190 - H * scale) / 2;
  c.save();
  c.scale(2, 2);
  background(c);
  c.restore();
  c.textBaseline = "alphabetic";
  c.textAlign = "left";
  c.fillStyle = "#f3efe9";
  fit(c, team[0].team, 1300, 72, 600, SG);
  c.fillText(team[0].team, 60, 104, 1300);
  c.textAlign = "right";
  c.fillStyle = "#b9b1a7";
  c.font = `500 34px ${SG}`;
  c.fillText(`${EVENT.name}, ${EVENT.dates}`, width - 60, 100, 700);
  c.save();
  c.beginPath();
  c.roundRect(left, top, team.length * W * scale, H * scale, 22);
  c.clip();
  team.forEach((p, i) => {
    c.save();
    c.translate(left + i * W * scale, top);
    c.scale(scale, scale);
    drawCard(c, p, { logo });
    c.restore();
  });
  c.restore();
}
