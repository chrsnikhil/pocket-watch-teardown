import { animate, stagger } from "animejs";
import * as THREE from "three";
import { binomial, BOARD, createGalton } from "@/modules/physics/galton";
import { type Kit, type Machine, many, part, pin, put, type Say } from "../kit";
import type { Colours } from "../tracks";

const EACH = 40;
const HEIGHT = 5.35;
const WIDTH = 3.75;

/** Coins falling through ten rows of pins. The pale line is where a fair board would end up. */
export function createCoins(kit: Kit, paint: Colours, say: Say): Machine {
  const board = createGalton();
  const { rows, gap, drop, ball, layer, most } = BOARD;
  const group = new THREE.Group();
  const face = new THREE.Group();
  group.add(face);
  group.rotation.set(-0.06, -0.34, 0);
  group.scale.setScalar(0.9);
  face.position.y = 2.2;
  const middle = 0.55 - HEIGHT / 2;
  part(
    face,
    new THREE.BoxGeometry(WIDTH, HEIGHT, 0.12),
    kit.paint(paint.deep, paint.glow, { day: 0.03, night: 0.06, gloss: 0.15 }),
    0,
    middle,
    -0.16,
  );
  for (const side of [-1, 1]) {
    part(
      face,
      new THREE.BoxGeometry(0.12, HEIGHT + 0.24, 0.42),
      kit.brass,
      side * (WIDTH / 2 + 0.06),
      middle,
      -0.02,
    );
    part(
      face,
      new THREE.BoxGeometry(WIDTH + 0.36, 0.12, 0.42),
      kit.brass,
      0,
      middle + side * (HEIGHT / 2 + 0.06),
      -0.02,
    );
    const lip = part(face, new THREE.BoxGeometry(0.62, 0.05, 0.24), kit.gold, side * 0.41, 0.5);
    lip.rotation.z = side * 0.62;
  }
  const pins = many(face, pin(BOARD.pin, 0.2, 14), kit.gold, (rows * (rows + 1)) / 2);
  const homes: { x: number; y: number; out: number }[] = [];
  for (let r = 0; r < rows; r++)
    for (let i = 0; i <= r; i++) homes.push({ x: (i - r / 2) * gap, y: -r * drop, out: 1 });
  const walls = many(face, new THREE.BoxGeometry(0.018, 2.02, 0.2), kit.steel, rows + 2);
  for (let i = 0; i < rows + 2; i++)
    put(walls, i, (i - rows / 2 - 0.5) * gap, board.floor - 1.04, 0);
  const share = binomial(rows);
  const curve = new THREE.CatmullRomCurve3(
    share.map(
      (s, i) =>
        new THREE.Vector3((i - rows / 2) * gap, board.bottom + (s * most * layer) / 2 + 0.02, 0.14),
    ),
  );
  part(
    face,
    new THREE.TubeGeometry(curve, 120, 0.014, 8),
    kit.paint(paint.print, paint.glow, { day: 0.35, night: 1.1 }),
  ).castShadow = false;
  const coins = many(face, pin(ball, 0.07, 28), kit.gold, most);
  const trap = { fall: 0 };
  coins.count = 0;
  let told = 0;
  let emptying = false;

  return {
    group,
    step(dt) {
      if (!emptying) board.step(dt);
    },
    frame() {
      homes.forEach((p, i) =>
        put(pins, i, p.x, p.y, 0.1 * p.out - 0.06, [1, 1, Math.max(0.01, p.out)]),
      );
      pins.instanceMatrix.needsUpdate = true;
      coins.count = board.coins.length;
      board.coins.forEach((c, i) =>
        put(coins, i, c.x, c.y - trap.fall * (1 + (i % 7) * 0.08), 0.02, 1, 0, 0, c.x * 14),
      );
      coins.instanceMatrix.needsUpdate = true;
      const done = board.landed;
      if (!done || done === told || board.waiting || done < board.coins.length) return;
      told = done;
      const near = board.counts.slice(rows / 2 - 1, rows / 2 + 2).reduce((a, b) => a + b, 0);
      say(
        `${done} coins: ${Math.round((near / done) * 100)}% stopped in the middle three slots. Fair turns would give ${Math.round((share[4] + share[5] + share[6]) * 100)}%.`,
      );
    },
    enter() {
      animate(homes, { out: [0, 1], delay: stagger(9), duration: 380, ease: "out(3)" });
      if (!board.coins.length) board.release(EACH);
    },
    act() {
      if (emptying) return;
      if (board.coins.length + board.waiting + EACH <= most) {
        say("Falling.");
        return board.release(EACH);
      }
      emptying = true;
      say("The board is full, so it empties first.");
      animate(trap, {
        fall: 7,
        duration: 900,
        ease: "in(2)",
        onComplete: () => {
          board.clear();
          trap.fall = 0;
          told = 0;
          emptying = false;
          board.release(EACH);
        },
      });
    },
  };
}
