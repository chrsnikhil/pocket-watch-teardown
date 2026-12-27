import { animate } from "animejs";
import * as THREE from "three";
import { createEscapement, FULL_AMPLITUDE } from "@/modules/physics/escapement";
import { trainAngles } from "@/modules/physics/gearTrain";
import { clamp } from "@/modules/physics/mainspring";
import { createPendulum } from "@/modules/physics/pendulum";
import { createStepper } from "@/modules/physics/stepper";
import { createHairspring } from "./hairspring";
import { createMaterials, studioEnvironment } from "./materials";
import { loadWatchModel } from "./model";
import { createResolutionGovernor, type Quality } from "./quality";
import { createCameraRig, createTeardown } from "./teardown";

const IST_OFFSET = 5.5 * 3600;
const BEATS_A_DAY = 86400 * 5;
const PALLET_SWING = (8 * Math.PI) / 180;
const UNLOCK_ANGLE = (22 * Math.PI) / 180;
const smooth = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

export interface Watch {
  /** Where the story should be. The watch follows with a critically damped spring. */
  goTo(time: number, shift: number, instantly?: boolean): void;
  /** Sets the mainspring directly, 0 to 1. */
  setWind(wind: number): void;
  /** Winds to full through the ratchet, and starts the balance if it had stopped. */
  windUp(): void;
  /** 0 is the studio, 1 is the dark room of the high-contrast theme. */
  glow(to: 0 | 1, instantly?: boolean): void;
  /** Lifts one part towards the viewer, or none. */
  highlight(part: string | null): void;
  /** Screen position of a part, in canvas pixels. */
  locate(part: string): { x: number; y: number };
  push(sideways: number, foreAndAft?: number): void;
  readonly running: boolean;
  readonly wind: number;
  /** For tests: largest distance of any part from its seat. */
  displacement(): number;
  start(): void;
  stop(): void;
  dispose(): void;
}

export async function createWatch(
  canvas: HTMLCanvasElement,
  {
    quality,
    onLost,
    onProgress,
  }: {
    quality: Exclude<Quality, "still">;
    onLost: () => void;
    onProgress?: (share: number) => void;
  },
): Promise<Watch> {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.35;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const manager = new THREE.LoadingManager();
  manager.onProgress = (_url, done, total) => onProgress?.(done / total);
  const materials = createMaterials("/watch/tex/", manager);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 2, 3000);
  scene.environment = studioEnvironment(renderer);
  const key = new THREE.DirectionalLight(0xfff2e2, 0.9);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(quality === "high" ? 2048 : 1024);
  Object.assign(key.shadow.camera, {
    left: -75,
    bottom: -75,
    right: 75,
    top: 75,
    near: 10,
    far: 400,
  });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.04;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x5dffb0, 0);
  rim.position.set(80, 40, -60);
  scene.add(rim, rim.target); // draws the edges in the dark

  const model = await loadWatchModel("/watch/watch.glb", materials, manager).catch((e: unknown) => {
    renderer.dispose();
    throw e;
  });
  const { parts, rotors, live } = model;
  scene.add(model.scene);
  const hair = createHairspring(quality === "high" ? 110 : 56);
  live.balance.add(hair.mesh);
  const cam = createCameraRig();
  const teardown = createTeardown(model, cam);

  // physics, at a fixed 480 steps a second
  const movement = createEscapement({ wind: 1 });
  const side = createPendulum({ omega: 3.1, zeta: 0.11 });
  const fore = createPendulum({ omega: 3.1, zeta: 0.11 });
  side.push(0.9);
  const follow = { time: 0, velocity: 0, target: 0, shift: 0.17, shiftTarget: 0.17 };
  const simulate = createStepper(480, (dt) => {
    movement.step(dt);
    side.step(dt);
    fore.step(dt);
    const w = 6.5; // critically damped, so it never overshoots
    follow.velocity += (w * w * (follow.target - follow.time) - 2 * w * follow.velocity) * dt;
    follow.time += follow.velocity * dt;
    follow.shift += (follow.shiftTarget - follow.shift) * (1 - Math.exp(-5 * dt));
  });

  const istBeats = () => ((Date.now() / 1000 + IST_OFFSET) % 86400) * 5;
  let handBeats = istBeats();
  let countedBeats = 0;
  let shownBeats = 0;
  const ratchet = { turns: 0 };
  const light = { dark: 0 };
  let highlighted: string | null = null;

  function moveParts(dt: number) {
    const spin = (name: string, angle: number) => {
      if (rotors[name]) rotors[name].rotation.z = angle;
    };
    shownBeats += (movement.beats - shownBeats) * (1 - Math.exp(-dt * 55)); // the escape wheel drops quickly onto the next pallet
    const newBeats = movement.beats - countedBeats;
    countedBeats = movement.beats;
    handBeats += newBeats;
    if (movement.running) {
      // a watchmaker setting the hands to India time
      const off = ((istBeats() - handBeats + BEATS_A_DAY * 1.5) % BEATS_A_DAY) - BEATS_A_DAY / 2;
      handBeats += off * (1 - Math.exp(-dt * 1.2));
    }
    const train = trainAngles(shownBeats);
    const hands = trainAngles(handBeats);
    spin("escape", train.escape);
    spin("fourth", train.fourth);
    spin("third", train.third);
    spin("center", train.center);
    spin("barrel", train.barrel);
    spin("barrelLid", train.barrel);
    spin("cannon", train.center);
    spin("minuteWheel", -train.center / 3);
    spin("hourWheel", train.center / 12);
    spin("secondHand", -hands.fourth);
    spin("minuteHand", -hands.center);
    spin("hourHand", -hands.center / 12);
    spin("balance", movement.theta);
    spin("pallet", -PALLET_SWING * clamp(movement.theta / UNLOCK_ANGLE, -1, 1));
    hair.update(movement.theta, FULL_AMPLITUDE);
    live.ratchet.rotation.z = live.barrelArbor.rotation.z = ratchet.turns * Math.PI * 2;
    live.crownWheel.rotation.z = -ratchet.turns * Math.PI * 2 * (982 / 720);
    for (const [name, layer] of Object.entries(live)) {
      const goal = name === highlighted ? 1 : 0;
      const now = (layer.userData.lift ?? 0) as number;
      if (now === goal) continue;
      const next =
        Math.abs(goal - now) < 0.002 ? goal : now + (goal - now) * (1 - Math.exp(-dt * 11));
      layer.userData.lift = next;
      layer.scale.setScalar(1 + 0.16 * next);
      layer.position.z = 2.4 * next;
    }
    const hanging = 1 - smooth((follow.time - 700) / 500);
    model.hang.rotation.set(fore.angle * 0.7 * hanging, 0, side.angle * hanging);
  }

  let width = 1;
  let height = 1;
  const target = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const seat = new THREE.Vector3();
  function moveCamera() {
    const portrait = Math.max(0, 1 - width / height);
    const narrow = width <= 860;
    const far = 1 + portrait * 1.35;
    const zoom = 1 - (1 - cam.zoom) * (portrait ? 0.45 : 1);
    target.set(cam.tx, cam.ty, cam.tz);
    eye.set(cam.x - cam.tx, cam.y - cam.ty, cam.z - cam.tz).multiplyScalar(far * zoom);
    for (const [weight, part] of [
      [cam.wRatchet, parts.ratchet],
      [cam.wBalance, parts.balance],
    ] as const)
      if (weight > 0) target.lerp(part.parent!.localToWorld(seat.copy(part.userData.home)), weight);
    camera.position.copy(target).add(eye);
    camera.lookAt(target);
    camera.fov = cam.fov;
    camera.aspect = width / height;
    camera.setViewOffset(
      width,
      height,
      narrow ? 0 : -follow.shift * width,
      narrow ? 0.19 * height : 0,
      width,
      height,
    );
    key.target.position.copy(target);
    key.position.copy(target).add(seat.set(-60, 90, 110));
  }

  const governor = createResolutionGovernor();
  const resize = () => {
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    renderer.setPixelRatio(
      Math.max(
        0.75,
        Math.min(devicePixelRatio || 1, quality === "high" ? 2 : 1.5) * governor.scale,
      ),
    );
    renderer.setSize(width, height, false);
  };
  const watchSize = new ResizeObserver(resize);
  watchSize.observe(canvas);
  resize();

  let frame = 0;
  let last = 0;
  let drawn = -1;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const gap = last ? now - last : 16;
    last = now;
    if (governor.sample(gap)) resize();
    draw(gap / 1000);
  };
  function draw(seconds: number) {
    simulate(seconds);
    const time = clamp(follow.time, 0, teardown.duration);
    if (Math.abs(time - drawn) > 0.01) {
      teardown.seek(time);
      drawn = time;
    }
    moveParts(Math.min(seconds, 0.1));
    moveCamera();
    renderer.render(scene, camera);
  }

  const lost = (e: Event) => {
    e.preventDefault();
    stop();
    onLost();
  };
  canvas.addEventListener("webglcontextlost", lost);
  const start = () => {
    if (!frame) {
      last = 0;
      frame = requestAnimationFrame(loop);
    }
  };
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };
  // Everything slow happens here, before the first frame: unpacking, uploads one per task, and shader building in parallel
  teardown.seek(0);
  moveParts(0);
  moveCamera();
  for (const texture of await materials.ready()) {
    renderer.initTexture(texture);
    await new Promise((r) => setTimeout(r));
  }
  await renderer.compileAsync(scene, camera);
  draw(0);

  return {
    goTo(time, shift, instantly = false) {
      follow.target = time;
      follow.shiftTarget = shift;
      if (instantly) {
        follow.time = time;
        follow.velocity = 0;
        follow.shift = shift;
      }
    },
    setWind(wind) {
      movement.wind = clamp(wind, 0, 1);
    },
    windUp() {
      const from = movement.wind;
      const state = { wind: from };
      const begin = ratchet.turns;
      if (!movement.running) movement.kick(11);
      animate(state, {
        wind: 1,
        duration: 1500,
        ease: "steps(24)",
        onUpdate: () => {
          movement.wind = state.wind;
        },
      });
      animate(ratchet, { turns: begin + 2 * (1 - from), duration: 1500, ease: "inOut(2)" });
    },
    glow(to, instantly = false) {
      const set = () => {
        scene.environmentIntensity = 1 - 0.8 * light.dark;
        key.intensity = 0.9 - 0.75 * light.dark;
        rim.intensity = 2.6 * light.dark;
        materials.glow(light.dark);
      };
      if (instantly) {
        light.dark = to;
        set();
      } else animate(light, { dark: to, duration: 1100, ease: "inOut(3)", onUpdate: set });
    },
    highlight(part) {
      highlighted = part;
    },
    locate(part) {
      const v = live[part].getWorldPosition(seat).project(camera);
      return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height };
    },
    push(sideways, foreAndAft = 0) {
      side.push(sideways);
      fore.push(foreAndAft);
    },
    get running() {
      return movement.running;
    },
    get wind() {
      return movement.wind;
    },
    displacement() {
      let worst = 0;
      for (const p of Object.values(parts))
        if (p.parent && !PIVOTED.has(p.name))
          worst = Math.max(worst, p.position.distanceTo(p.userData.home));
      return worst;
    },
    start,
    stop,
    dispose() {
      stop();
      watchSize.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      teardown.cancel();
      hair.dispose();
      model.dispose();
      materials.dispose();
      scene.environment?.dispose();
      key.dispose();
      rim.dispose();
      renderer.dispose();
    },
  };
}
/** Parts hung from a hinge are measured from that hinge, so their seat differs from the model's. */
const PIVOTED = new Set(
  ["bezel", "dial", "cock", "palletBridge", "barrelBridge", "trainBridge", "click"].map(
    (n) => `slot_${n}`,
  ),
);
