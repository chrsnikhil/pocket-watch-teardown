import { animate, spring } from "animejs";
import * as THREE from "three";
import { DRUM, fallen, flapsBetween, layOut } from "@/modules/physics/flap";
import { type Kit, type Machine, part, type Say } from "../kit";
import type { Colours } from "../tracks";

const ROWS = 3;
const COLUMNS = 8;
const W = 0.5;
const H = 0.82;
const GAP_X = 0.065;
const GAP_Y = 0.16;
const FAST = 0.052;
const LAST = 0.15;
const EXAMPLES = ["Ship it", "Fix the bug", "Read the docs", "Take a break", "It works!"];
const SHEET = { across: 8, down: Math.ceil(DRUM.length / 8), w: 128, h: 210 };

/** Every letter painted once on one sheet. */
function letters(print: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = SHEET.across * SHEET.w;
  canvas.height = SHEET.down * SHEET.h;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#0e0c12";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.font = `600 ${SHEET.h * 0.78}px ${getComputedStyle(document.body).fontFamily}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = print;
  [...DRUM].forEach((letter, i) => {
    const x = (i % SHEET.across) * SHEET.w;
    const y = Math.floor(i / SHEET.across) * SHEET.h;
    c.save();
    c.beginPath();
    c.rect(x, y, SHEET.w, SHEET.h);
    c.clip();
    c.fillText(letter, x + SHEET.w / 2, y + SHEET.h * 0.53, SHEET.w * 0.86);
    c.restore();
  });
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function half(i: number, top: boolean): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(W, H / 2);
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  const col = i % SHEET.across;
  const row = Math.floor(i / SHEET.across);
  for (let v = 0; v < 4; v++)
    uv.setXY(
      v,
      (col + uv.getX(v)) / SHEET.across,
      1 - (row + 1 - (uv.getY(v) + (top ? 1 : 0)) / 2) / SHEET.down,
    );
  return g;
}

/** A split-flap board. Every letter falls about its hinge, and a drum that has gone past a letter goes all the way round. */
export function createFlaps(kit: Kit, paint: Colours, say: Say): Machine {
  const group = new THREE.Group();
  const texture = letters(paint.print);
  const tops = [...DRUM].map((_, i) => half(i, true));
  const bottoms = [...DRUM].map((_, i) => half(i, false));
  group.rotation.set(-0.05, -0.38, 0);
  group.position.y = 0.1;
  const ink = kit.paint("#ffffff", "#ffffff", {
    day: 0.45,
    night: 1,
    roughness: 0.8,
    gloss: 0,
    map: texture,
  });
  const wide = COLUMNS * (W + GAP_X) + 0.34;
  const tall = ROWS * (H + GAP_Y) + 0.3;
  part(group, new THREE.BoxGeometry(wide, tall, 0.5), kit.black, 0, 0, -0.3);
  for (const s of [-1, 1]) {
    part(
      group,
      new THREE.BoxGeometry(wide + 0.3, 0.16, 0.74),
      kit.paint(paint.base, paint.glow, { night: 0.55 }),
      0,
      s * (tall / 2 + 0.08),
      -0.2,
    );
    part(group, new THREE.BoxGeometry(0.1, tall, 0.68), kit.brass, s * (wide / 2 + 0.05), 0, -0.2);
  }
  for (const s of [-1, 1]) {
    const foot = part(
      group,
      new THREE.BoxGeometry(0.14, 0.75, 0.3),
      kit.brass,
      s * wide * 0.32,
      -tall / 2 - 0.5,
      -0.25,
    );
    foot.castShadow = false;
  }
  const knob = part(
    group,
    new THREE.CylinderGeometry(0.24, 0.24, 0.16, 24).rotateZ(Math.PI / 2),
    kit.gold,
    wide / 2 + 0.2,
    0,
    -0.2,
  );

  const cells = Array.from({ length: ROWS * COLUMNS }, (_, n) => {
    const cell = new THREE.Group();
    const leaf = new THREE.Group();
    cell.position.set(
      ((n % COLUMNS) - (COLUMNS - 1) / 2) * (W + GAP_X),
      ((ROWS - 1) / 2 - Math.floor(n / COLUMNS)) * (H + GAP_Y),
      0,
    );
    group.add(cell);
    cell.add(leaf);
    const up = part(cell, tops[0], ink, 0, H / 4 + 0.006, 0);
    const down = part(cell, bottoms[0], ink, 0, -H / 4 - 0.006, 0);
    const front = part(leaf, tops[0], ink, 0, H / 4 + 0.006, 0.012);
    const back = part(leaf, bottoms[0], ink, 0, H / 4 + 0.006, 0.008);
    back.rotation.x = Math.PI;
    for (const m of [up, down, front, back]) m.castShadow = false;
    const axle = part(
      cell,
      new THREE.CylinderGeometry(0.012, 0.012, W + GAP_X * 0.7, 8).rotateZ(Math.PI / 2),
      kit.black,
      0,
      0,
      0.02,
    );
    axle.castShadow = false;
    return { leaf, up, down, front, back, now: 0, left: 0, share: 1, wait: 0 };
  });
  type Cell = (typeof cells)[number];
  const dress = (c: Cell) => {
    const next = (c.now + 1) % DRUM.length;
    const falling = c.left > 0;
    c.up.geometry = tops[falling ? next : c.now];
    c.front.geometry = tops[c.now];
    c.back.geometry = bottoms[next];
    c.down.geometry = bottoms[c.now];
  };
  let example = 0;
  let turning = 0;
  function show(text: string) {
    layOut(text, ROWS, COLUMNS)
      .join("")
      .split("")
      .forEach((letter, n) => {
        const c = cells[n];
        c.left =
          flapsBetween(DRUM[(c.now + (c.share < 1 ? 1 : 0)) % DRUM.length], letter) +
          (c.share < 1 ? 1 : 0);
        if (c.share >= 1 && c.left) {
          c.wait = (n % COLUMNS) * 0.045 + Math.floor(n / COLUMNS) * 0.09;
          c.share = 0;
          dress(c);
        }
      });
  }

  return {
    group,
    frame(seconds) {
      let busy = false;
      for (const c of cells) {
        let time = seconds;
        while (c.left > 0 && time > 0) {
          busy = true;
          if (c.wait > 0) {
            const used = Math.min(c.wait, time);
            c.wait -= used;
            time -= used;
            continue;
          }
          const long = c.left <= 2 ? LAST : FAST;
          const rest = (1 - c.share) * long;
          if (time < rest) {
            c.share += time / long;
            break;
          }
          time -= rest;
          c.now = (c.now + 1) % DRUM.length;
          c.left--;
          c.share = c.left ? 0 : 1;
          dress(c);
        }
        c.leaf.rotation.x = c.left > 0 ? fallen(c.share) : 0;
      }
      turning += ((busy ? 1 : 0) - turning) * (1 - Math.exp(-seconds * 6));
      knob.rotation.x += turning * seconds * 9;
    },
    enter() {
      animate(group.scale, {
        x: [0.86, 1],
        y: [0.86, 1],
        z: [0.86, 1],
        ease: spring({ stiffness: 90, damping: 12 }),
      });
      if (cells.every((c) => !c.now && !c.left)) show(EXAMPLES[0]);
    },
    act(value) {
      const text = value.trim() || EXAMPLES[(example = (example + 1) % EXAMPLES.length)];
      show(text);
      say(
        /[^\sA-Z0-9.,!?&+\-/:]/i.test(text.normalize("NFKD").replace(/\p{M}/gu, ""))
          ? "The drums hold only English letters, numbers and . , ! ? & + - / :"
          : "",
      );
    },
  };
}
