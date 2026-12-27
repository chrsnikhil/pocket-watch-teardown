import { createTimeline, cubicBezier, type FunctionValue, spring, stagger } from "animejs";
import "animejs/adapters/three";
import * as THREE from "three";
import type { WatchModel } from "./model";

export interface CameraRig {
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  fov: number;
  zoom: number;
  wRatchet: number;
  wBalance: number;
}
export const createCameraRig = (): CameraRig => ({
  x: 26,
  y: 10,
  z: 165,
  tx: 0,
  ty: 6,
  tz: 0,
  fov: 30,
  zoom: 1,
  wRatchet: 0,
  wBalance: 0,
});

const RAD = Math.PI / 180;
/** A value worked out for each part. anime.js types its targets as DOM elements; the three.js adapter passes objects. */
const each = (value: (part: THREE.Object3D, index: number) => number) =>
  value as unknown as FunctionValue;
const FAN = [
  "balance",
  "pallet",
  "escape",
  "fourth",
  "third",
  "center",
  "barrel",
  "barrelLid",
  "mainspring",
  "barrelArbor",
  "ratchet",
  "crownWheel",
  "scrRatchet",
  "scrCrown",
];

/** The service order of an ETA 6497-1, by chrsnikhil: every part moves as a watchmaker would move it. Seeked, never played. */
export function createTeardown(
  { parts: P, rotors, root, mount, chain }: WatchModel,
  cam: CameraRig,
) {
  const has = (...names: string[]) => names.map((n) => P[n]).filter(Boolean);
  const home = (o: THREE.Object3D) => o.userData.home as THREE.Vector3;
  const at = (n: string) => home(P[n]);
  const snap = cubicBezier(0.7, 0, 0.2, 1);

  /** Hangs a part from a hinge at `point`, whose x axis is turned by `degrees`, without moving the part. */
  const pivot = (name: string, x: number, y: number, z: number, degrees = 0) => {
    const part = P[name];
    const g = new THREE.Group();
    const point = new THREE.Vector3(x, y, z);
    g.position.copy(point);
    g.rotation.z = degrees * RAD;
    part.parent!.add(g);
    g.add(part);
    part.position.sub(point).applyAxisAngle(new THREE.Vector3(0, 0, 1), -g.rotation.z);
    part.rotation.z -= g.rotation.z;
    return g;
  };
  const bezel = pivot("bezel", 0, -22.8, 4.65);
  const dial = pivot("dial", 0, 0, 2.32, 110);
  const cock = pivot("cock", 15.3, 3.46, 2.78, -35.4);
  const palletBridge = pivot("palletBridge", 6.91, -7.92, 1.07);
  const barrelBridge = pivot("barrelBridge", -11.62, -7.54, 2.15, 133.7);
  const trainBridge = pivot("trainBridge", -8.05, -12.52, 2.15, 100);
  const click = pivot("click", -13.47, -2.77, 2.95);

  /** Turns at 0.25 mm a thread, then lifts clear with a tweezers wobble. hand -1 is a right-hand thread. */
  const unscrew = (turns: number, hand: 1 | -1, lift: number) => ({
    rotateZ: { to: hand * 360 * turns, duration: 340 * turns, ease: "linear" },
    z: [
      { to: 0.25 * turns, duration: 340 * turns, ease: "linear" },
      { to: lift + 4, duration: 380, ease: "out(3)" },
      { to: lift, duration: 260, ease: "inOut(2)" },
    ],
    rotateX: [
      { to: 0, duration: 340 * turns },
      { to: 22, duration: 300, ease: "out(2)" },
      { to: 0, duration: 340, ease: "inOut(2)" },
    ],
  });
  const hands = has("hourHand", "minuteHand", "secondHand");
  const tl = createTimeline({ autoplay: false, defaults: { ease: "inOut(3)", duration: 650 } });

  // hanging on its chain
  tl.add(cam, { x: 78, y: 30, z: 148, ty: 10, fov: 28, duration: 1000, ease: "inOut(2)" }, 0)
    // the front: bezel, hands, dial
    .add(chain, { y: 95, duration: 700, ease: "in(3)" }, 1000)
    .add(
      cam,
      { x: 98, y: 46, z: 150, tx: 0, ty: 4, tz: 8, fov: 30, duration: 1300, ease: snap },
      1000,
    )
    .add(
      bezel,
      {
        rotateX: [
          { to: 9, duration: 240, ease: "out(3)" },
          { to: 32, duration: 420, ease: "inOut(2)" },
          { to: 12, duration: 520, ease: "inOut(2)" },
        ],
      },
      1200,
    )
    .add(bezel, { z: 18, duration: 620 }, 1440)
    .add(bezel, { x: -64, y: 34, rotateY: -55, duration: 700, ease: "in(3)" }, 1980)
    .add(P.bezel, { scale: 0.001, duration: 160, ease: "in(2)" }, 2540)
    .add(
      hands,
      {
        z: each((_, i) => [8.5, 11, 6][i]),
        duration: 380,
        ease: "out(4)",
        delay: stagger(60, { from: "last" }),
      },
      1500,
    )
    .add(
      hands,
      {
        rotateZ: [
          { to: -14, duration: 140 },
          { to: 8, duration: 140 },
          { to: 0, duration: 140 },
        ],
        ease: "inOut(2)",
        delay: stagger(60, { from: "last" }),
      },
      1520,
    )
    .add(
      hands,
      {
        x: [
          { to: 18, duration: 300 },
          { to: 36, duration: 300 },
        ],
        y: [
          { to: 14, duration: 300 },
          { to: 6, duration: 300 },
        ],
        rotateY: [
          { to: 60, duration: 300 },
          { to: 90, duration: 300 },
        ],
        ease: "inOut(2)",
        delay: stagger(70),
      },
      2000,
    )
    .add(hands, { scale: 0.001, duration: 140, ease: "in(2)", delay: stagger(70) }, 2480)
    .add(
      dial,
      {
        rotateX: [
          { to: 4, duration: 220, ease: "out(2)" },
          { to: -4, duration: 260 },
          { to: 0, duration: 200 },
        ],
      },
      1800,
    )
    .add(P.dial, { z: 4.6, duration: 520, ease: "out(3)" }, 1800)
    .add(dial, { rotateX: -75, z: 30, y: 44, duration: 520 }, 2450)
    .add(P.dial, { scale: 0.001, duration: 100, ease: "in(3)" }, 2900)
    // the case: turned over and opened
    .add(root, { rotateY: 180, duration: 900 }, 3000)
    .add(
      root,
      {
        rotateX: [
          { to: 14, duration: 400, ease: "out(2)" },
          { to: -6, duration: 300 },
          { to: 0, duration: 200 },
        ],
      },
      3000,
    )
    .add(
      root,
      {
        y: [
          { to: 8, duration: 450, ease: "out(2)" },
          { to: 0, duration: 450, ease: "in(2)" },
        ],
      },
      3000,
    )
    .add(
      cam,
      {
        x: [
          { to: -20, duration: 500 },
          { to: -66, duration: 500 },
        ],
        z: [
          { to: 176, duration: 500 },
          { to: 168, duration: 500 },
        ],
        y: 12,
        ty: -8,
        tz: 0,
        fov: 32,
        ease: "inOut(2)",
      },
      3000,
    )
    .add(P.hinge, { rotateX: -118, ease: spring({ bounce: 0.3, duration: 720 }) }, 3850)
    .add(P.cuvette, { rotateX: -96, ease: spring({ bounce: 0.2, duration: 640 }) }, 4080)
    .add(P.crown, { rotateY: 300, duration: 400, ease: "inOut(2)" }, 4150)
    .add(rotors.ratchet, { rotateZ: 300, duration: 400, ease: "inOut(2)" }, 4150)
    .add(rotors.crownWheel, { rotateZ: -409, duration: 400, ease: "inOut(2)" }, 4150)
    .add(
      P.crown,
      {
        y: [
          { to: 10.5, duration: 260, ease: "out(4)" },
          { to: 9, duration: 160 },
        ],
      },
      4560,
    )
    .add(mount, { z: -16, duration: 600, ease: "out(3)" }, 4600)
    .add(P.band, { x: -60, rotateY: -30, duration: 520, ease: "in(3)" }, 4700)
    .add(P.casingRing, { x: 60, rotateY: 30, duration: 520, ease: "in(3)" }, 4740)
    .add(
      has("hinge", "cuvette"),
      { y: each((o) => home(o).y - 40), duration: 520, ease: "in(3)", delay: stagger(70) },
      4760,
    )
    .add(
      has("pendant", "crown"),
      {
        y: each((o) => (o === P.crown ? 9 : 0) + 40),
        duration: 520,
        ease: "in(3)",
        delay: stagger(70),
      },
      4720,
    )
    .add(
      has("band", "casingRing", "hinge", "cuvette", "pendant", "crown"),
      { scale: 0.001, duration: 160, ease: "in(2)" },
      5080,
    )
    // the movement, set down flat
    .add(mount, { z: 0, rotateX: 90, rotateZ: 28, duration: 900 }, 5200)
    .add(
      mount,
      {
        y: [
          { to: 2.5, duration: 640, ease: "out(2)" },
          { to: 0, duration: 320 },
        ],
      },
      5200,
    )
    .add(
      cam,
      {
        x: [
          { to: -70, duration: 550 },
          { to: 0, duration: 550 },
        ],
        y: [
          { to: 40, duration: 550 },
          { to: 62, duration: 550 },
        ],
        z: [
          { to: 110, duration: 550 },
          { to: 96, duration: 550 },
        ],
        ty: 3,
        fov: 28,
        ease: "inOut(2)",
      },
      5200,
    )
    .add(cam, { x: 34, y: 56, tx: 6, fov: 26, duration: 500, ease: "inOut(2)" }, 6300)
    // winding, then the click is taken off and the spring lets down
    .add(cam, { wRatchet: 0.6, zoom: 0.84, fov: 24, duration: 800, ease: "inOut(2)" }, 6800)
    .add(has("ratchet", "barrelArbor"), { rotateZ: 720, duration: 1100, ease: "inOut(2)" }, 6800)
    .add(P.crownWheel, { rotateZ: -982, duration: 1100, ease: "inOut(2)" }, 6800)
    .add(
      click,
      {
        rotateZ: Array.from({ length: 16 }, (_, k) => ({
          to: k % 2 ? 0 : 7,
          duration: 68,
          ease: k % 2 ? "in(2)" : "out(2)",
        })),
      },
      6800,
    )
    .add(
      P.mainspring,
      {
        scale: [
          { to: 0.97, duration: 550 },
          { to: 1, duration: 550 },
        ],
        ease: "inOut(2)",
      },
      6850,
    )
    .add(P.scrClick, unscrew(2.5, -1, 44.5), 7450)
    .add(click, { rotateZ: -30, duration: 500 }, 7900)
    .add(has("ratchet", "barrelArbor"), { rotateZ: 0, duration: 420, ease: "out(3)" }, 7900)
    .add(P.crownWheel, { rotateZ: 0, duration: 420, ease: "out(3)" }, 7900)
    .add(P.click, { z: 37.5, duration: 500 }, 7750)
    // the escapement: the balance hangs from the cock, the pallet bridge flips
    .add(
      cam,
      { wRatchet: 0, wBalance: 0.75, zoom: 0.74, fov: 24, duration: 900, ease: "inOut(2)" },
      8000,
    )
    .add(P.scrCock, unscrew(2.5, -1, 45), 8200)
    .add(cam, { wBalance: 0.45, zoom: 0.9, duration: 700, ease: "inOut(2)" }, 9250)
    .add(
      cock,
      {
        rotateX: [
          { to: -22, duration: 300, ease: "out(2)" },
          { to: 0, duration: 600 },
        ],
      },
      9050,
    )
    .add(P.cock, { z: 42, duration: 600 }, 9350)
    .add(
      P.balance,
      {
        z: [
          { to: 3, duration: 300, ease: "out(2)" },
          { to: 41, duration: 600, ease: "inOut(3)" },
          { to: 27, duration: 500, ease: "out(3)" },
        ],
        rotateY: [
          { to: 25, duration: 900 },
          { to: 0, duration: 500 },
        ],
        ease: "inOut(2)",
      },
      9050,
    )
    .add(
      P.balance,
      {
        rotateZ: [
          { to: 4, duration: 220 },
          { to: -3, duration: 220 },
          { to: 1.5, duration: 220 },
          { to: 0, duration: 220 },
        ],
        x: [
          { to: at("balance").x + 0.5, duration: 220 },
          { to: at("balance").x - 0.4, duration: 220 },
          { to: at("balance").x, duration: 220 },
        ],
        ease: "inOut(2)",
      },
      9350,
    )
    .add(
      has("scrPB1", "scrPB2"),
      { ...unscrew(2, -1, 24.5), delay: stagger(140, { from: "last" }) },
      9100,
    )
    .add(
      palletBridge,
      {
        rotateY: 180,
        z: 21,
        x: palletBridge.position.x - 4,
        y: palletBridge.position.y - 6,
        duration: 600,
      },
      9700,
    )
    .add(
      has("scrPB1", "scrPB2"),
      {
        x: each((o) => home(o).x - 4),
        y: each((o) => home(o).y - 6),
        duration: 400,
        ease: "inOut(2)",
      },
      9900,
    )
    .add(P.pallet, { z: 15, duration: 450, ease: "out(3)" }, 9850)
    .add(
      P.pallet,
      {
        rotateX: [
          { to: -40, duration: 300 },
          { to: 0, duration: 400 },
        ],
        ease: "inOut(2)",
      },
      9850,
    )
    // winding wheels roll off like coins, bridges lift from one end
    .add(
      cam,
      {
        wBalance: 0,
        zoom: 1,
        x: 0,
        y: 94,
        z: 166,
        tx: 0,
        ty: 19,
        fov: 29,
        duration: 1800,
        ease: "inOut(2)",
      },
      10200,
    )
    .add(P.scrRatchet, unscrew(2.5, -1, 44), 10200)
    .add(P.scrCrown, unscrew(2.5, 1, 41.5), 10450)
    .add(
      P.ratchet,
      {
        z: [
          { to: 8, duration: 260, ease: "out(2)" },
          { to: 9.9, duration: 300 },
          { to: 9.9, duration: 600 },
          { to: 3.3, duration: 520, ease: "out(4)" },
        ],
        rotateY: [
          { to: 0, duration: 260 },
          { to: 90, duration: 300, ease: "inOut(2)" },
          { to: 90, duration: 600 },
          { to: 180, duration: 520, ease: "out(4)" },
        ],
        y: [
          { to: at("ratchet").y, duration: 560 },
          { to: at("ratchet").y + 13, duration: 600, ease: "linear" },
        ],
        rotateZ: [
          { to: 0, duration: 560 },
          { to: 107, duration: 600, ease: "linear" },
        ],
      },
      10600,
    )
    .add(
      P.crownWheel,
      {
        z: [
          { to: 7, duration: 260, ease: "out(2)" },
          { to: 7.75, duration: 300 },
          { to: 7.75, duration: 600 },
          { to: 3, duration: 520, ease: "out(4)" },
        ],
        rotateX: [
          { to: 0, duration: 260 },
          { to: 90, duration: 300, ease: "inOut(2)" },
          { to: 90, duration: 600 },
          { to: 180, duration: 520, ease: "out(4)" },
        ],
        x: [
          { to: at("crownWheel").x, duration: 560 },
          { to: at("crownWheel").x + 11, duration: 600, ease: "linear" },
        ],
        rotateZ: [
          { to: 0, duration: 560 },
          { to: -131, duration: 600, ease: "linear" },
        ],
      },
      10850,
    )
    .add(
      has("scrBB1", "scrBB2", "scrBB3"),
      { ...unscrew(2.5, -1, 40.5), delay: stagger(160, { from: "center" }) },
      11000,
    )
    .add(
      barrelBridge,
      {
        rotateX: [
          { to: -14, duration: 320, ease: "out(2)" },
          { to: 0, duration: 640 },
        ],
      },
      11500,
    )
    .add(P.barrelBridge, { z: 33.5, duration: 640 }, 11820)
    .add(
      has("scrTB1", "scrTB2"),
      { ...unscrew(2.5, -1, 35.5), delay: stagger(140, { from: "last" }) },
      11350,
    )
    .add(
      trainBridge,
      {
        rotateX: [
          { to: 14, duration: 320, ease: "out(2)" },
          { to: 0, duration: 640 },
        ],
      },
      11750,
    )
    .add(P.trainBridge, { z: 28.5, duration: 640 }, 12070)
    // the going train, lifted wheel by wheel; the barrel opened
    .add(cam, { x: -30, y: 92, z: 165, ty: 19, duration: 2200, ease: "inOut(2)" }, 12400)
    .add(
      has("escape", "fourth", "third", "center"),
      { rotateZ: 180, duration: 700, ease: "inOut(2)", delay: stagger(210) },
      12400,
    )
    .add(P.barrel, { z: 6.5, rotateZ: -90, duration: 500 }, 13300)
    .add(P.barrelLid, { z: 13.5, rotateX: 180, x: at("barrelLid").x + 3, duration: 600 }, 13550)
    .add(P.mainspring, { z: 10, duration: 400, ease: "out(3)" }, 13850)
    .add(
      P.mainspring,
      { scaleX: 1.22, scaleY: 1.22, ease: spring({ bounce: 0.45, duration: 600 }) },
      14100,
    )
    .add(P.mainspring, { rotateZ: -200, duration: 600, ease: "out(4)" }, 14100)
    .add(P.barrelArbor, { z: 17, rotateZ: 540, duration: 700, ease: "inOut(2)" }, 14200);

  (
    [
      ["escape", 12],
      ["fourth", 15],
      ["third", 19],
      ["center", 23],
    ] as const
  ).forEach(([name, lift], i) =>
    tl.add(
      P[name],
      {
        z: [
          { to: lift + 4, duration: 360, ease: "out(3)" },
          { to: lift, duration: 260, ease: "inOut(2)" },
        ],
        rotateX: [
          { to: 18, duration: 220 },
          { to: 0, duration: 220 },
        ],
      },
      12400 + i * 210,
    ),
  );

  // every part, fanned out in service order
  const orbit = (
    from: number,
    to: number,
    steps = 8,
    radius = 183,
    elevation = 23.5 * RAD,
    centre = 19,
  ) => {
    const keys = Array.from({ length: steps }, (_, i) => {
      const s = (i + 1) / steps;
      const k = s < 0.5 ? 2 * s * s : 1 - (2 - 2 * s) ** 2 / 2;
      const a = (from + (to - from) * k) * RAD;
      return [
        radius * Math.cos(elevation) * Math.sin(a),
        centre + radius * Math.sin(elevation),
        radius * Math.cos(elevation) * Math.cos(a),
      ];
    });
    const axis = (n: number) => keys.map((v) => ({ to: v[n], duration: 2400 / steps }));
    return { x: axis(0), y: axis(1), z: axis(2) };
  };
  const clockwise = each((o) => ((Math.atan2(home(o).y, home(o).x) / Math.PI + 1) / 2) * 500);
  tl.add(mount, { rotateZ: 70, rotateX: 68, duration: 2400, ease: "inOut(2)" }, 14800)
    .add(cam, { ...orbit(-10.3, 35), tx: 0, ty: 19, tz: 0, fov: 30, ease: "linear" }, 14800)
    .add(
      has("keyless", "cannon", "minuteWheel", "hourWheel"),
      { z: each((_, i) => [-20, -27.5, -26, -31][i]), duration: 700, delay: stagger(90) },
      14800,
    )
    .add(
      has(...FAN),
      {
        x: each((o) => home(o).x * 1.45),
        y: each((o) => home(o).y * 1.45),
        duration: 1100,
        delay: clockwise,
      },
      14900,
    )
    .add(P.ratchet, { z: 41, rotateY: 360, duration: 900 }, 14900)
    .add(P.crownWheel, { z: 38.5, rotateX: 360, duration: 900 }, 14900);
  return tl;
}
