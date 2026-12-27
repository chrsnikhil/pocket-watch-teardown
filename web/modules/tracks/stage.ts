import { animate } from "animejs";
import * as THREE from "three";
import { clamp } from "@/modules/physics/mainspring";
import { createStepper } from "@/modules/physics/stepper";
import { studioEnvironment } from "@/modules/watch/materials";
import { createResolutionGovernor, type Quality } from "@/modules/watch/quality";
import { createKit, type Machine, part, ring, rod } from "./kit";
import { createCoins } from "./machines/coins";
import { createFlaps } from "./machines/flaps";
import { createHeartMachine } from "./machines/heart";
import { createOrrery } from "./machines/orrery";
import { createPendulums } from "./machines/pendulums";
import { createScale } from "./machines/scale";
import { createSunflower } from "./machines/sunflower";
import { createWheel } from "./machines/wheel";
import { colours, TRACKS } from "./tracks";

/** Distance between two machines, the width one needs, and how far off centre one still counts as seen. */
const STUDIO = { around: 0.62, key: 2.3, rim: 1.4 };
const APART = 11;
const NEEDS = 6.1;
const SEEN = 0.72;
const PITCH = 1.1;

export interface Stage {
  /** Where the reader is: 0 is the wheel, 1 to 7 are the tracks, and halves are between two. */
  goTo(place: number, instantly?: boolean): void;
  /** Works a track's machine. */
  act(track: number, value?: string): void;
  /** Turns the wheel to a track, or lets it go. */
  choose(track: number | null): void;
  point(x: number, y: number): void;
  darken(to: 0 | 1, instantly?: boolean): void;
  /** For tests and pictures. */
  readonly place: number;
  start(): void;
  stop(): void;
  dispose(): void;
}

/**
 * One tall cabinet with a single drive shaft, and a machine for each track along it. The camera travels down as the page
 * scrolls. Only the machines that can be seen are worked and drawn.
 */
export async function createStage(
  canvas: HTMLCanvasElement,
  {
    quality,
    say,
    onLost,
  }: {
    quality: Exclude<Quality, "still">;
    say: (track: number, words: string) => void;
    onLost: () => void;
  },
): Promise<Stage> {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 80);
  const kit = createKit();
  scene.environment = studioEnvironment(renderer);
  const key = new THREE.DirectionalLight(0xfff2e2, STUDIO.key);
  const rim = new THREE.DirectionalLight(0xffffff, 0.5);
  scene.add(key, key.target, rim, rim.target);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(quality === "high" ? 2048 : 1024);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 30 });
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;

  const paints = TRACKS.map(colours);
  const tell = (i: number) => (words: string) => say(i, words);
  const wheel = createWheel(kit, paints);
  const makers: (() => Machine)[] = [
    () => createOrrery(kit, paints[0], tell(0)),
    () => createHeartMachine(kit, paints[1], tell(1)),
    () => createCoins(kit, paints[2], tell(2)),
    () => createScale(kit, paints[3], tell(3)),
    () => createFlaps(kit, paints[4], tell(4)),
    () => createSunflower(kit, paints[5], tell(5)),
    () => createPendulums(kit, paints[6], paints, tell(6)),
  ];
  const machines: Machine[] = [wheel];
  for (const make of makers) {
    await new Promise((r) => setTimeout(r));
    machines.push(make());
  } // one a task, so the page never stops answering
  const holders = machines.map((m, i) => {
    const holder = new THREE.Group();
    holder.position.y = -i * APART;
    holder.add(m.group);
    scene.add(holder);
    return holder;
  });
  const tints = [new THREE.Color("#ffe2b0"), ...paints.map((p) => new THREE.Color(p.glow))];

  // the shaft behind them all, with a thread that seems to travel as it turns
  const shaft = new THREE.Group();
  const long = machines.length * APART + 16;
  shaft.position.set(2.75, -((machines.length - 1) * APART) / 2, -3.4);
  scene.add(shaft);
  part(shaft, rod(0.13, long, 28), kit.steel);
  const thread = new THREE.CatmullRomCurve3([]);
  thread.getPoint = (t, to = new THREE.Vector3()) => {
    const y = (t - 0.5) * long;
    const a = (y / PITCH) * Math.PI * 2;
    return to.set(Math.cos(a) * 0.15, y, Math.sin(a) * 0.15);
  };
  part(shaft, new THREE.TubeGeometry(thread, Math.round(long * 14), 0.036, 6), kit.gold);
  machines.forEach((_, i) => {
    for (const s of [-1, 1]) {
      const collar = part(
        shaft,
        ring(0.21, 0.07, 48).rotateX(Math.PI / 2),
        kit.brass,
        0,
        -shaft.position.y - i * APART + s * 4.9,
      );
      collar.castShadow = false;
    }
  });

  const follow = { place: 0, velocity: 0, target: 0 };
  const lean = { x: 0, y: 0, toX: 0, toY: 0 };
  const light = { dark: 0 };
  let speed = 0;
  let entered = -1;
  const seen = (i: number) => Math.abs(follow.place - i) < SEEN;
  const simulate = createStepper(480, (dt) => {
    const w = 7;
    follow.velocity += (w * w * (follow.target - follow.place) - 2 * w * follow.velocity) * dt;
    follow.place += follow.velocity * dt;
    speed += (0.5 + follow.velocity * 7 - speed) * (1 - Math.exp(-2.6 * dt));
    shaft.rotation.y += speed * dt; // a heavy flywheel: it takes up speed, and keeps it
    lean.x += (lean.toX - lean.x) * (1 - Math.exp(-3 * dt));
    lean.y += (lean.toY - lean.y) * (1 - Math.exp(-3 * dt));
    machines.forEach((m, i) => {
      if (seen(i)) m.step?.(dt);
    });
  });

  let width = 1;
  let height = 1;
  const governor = createResolutionGovernor();
  const eye = new THREE.Vector3();
  const dim = new THREE.Color();
  function draw(seconds: number) {
    simulate(seconds);
    const near = Math.round(clamp(follow.place, 0, machines.length - 1));
    const y = -follow.place * APART;
    if (near !== entered && Math.abs(follow.place - near) < 0.42) {
      entered = near;
      machines[near].enter();
    }
    wheel.spin(-follow.velocity * seconds * 1.6);
    machines.forEach((m, i) => {
      holders[i].visible = seen(i);
      if (holders[i].visible) m.frame(Math.min(seconds, 0.1));
    });
    const narrow = width <= 860;
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const room = narrow ? width / height : (width / height) * 0.62;
    const far = NEEDS / 2 / half / Math.min(narrow ? 0.98 : 0.94, room);
    camera.aspect = width / height;
    camera.position.copy(eye.set(lean.x * 1.1, y + 0.35 + lean.y * 0.6, far));
    camera.lookAt(0, y, 0);
    camera.setViewOffset(
      width,
      height,
      narrow ? 0 : -0.19 * width,
      narrow ? 0.235 * height : 0,
      width,
      height,
    );
    key.position.set(-5, y + 7, 9);
    key.target.position.set(0, y, 0);
    rim.position.set(6, y + 2.5, -7);
    rim.target.position.set(0, y, 0);
    rim.color.lerp(dim.copy(tints[near]), 1 - Math.exp(-seconds * 4));
    renderer.render(scene, camera);
  }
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
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  resize();

  let frame = 0;
  let last = 0;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const gap = last ? now - last : 16;
    last = now;
    if (governor.sample(gap)) resize();
    draw(gap / 1000);
  };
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
  const lost = (e: Event) => {
    e.preventDefault();
    stop();
    onLost();
  };
  canvas.addEventListener("webglcontextlost", lost);
  const relight = () => {
    const k = light.dark;
    scene.environmentIntensity = STUDIO.around + (0.12 - STUDIO.around) * k;
    key.intensity = STUDIO.key + (0.5 - STUDIO.key) * k;
    rim.intensity = STUDIO.rim + (4.5 - STUDIO.rim) * k;
    kit.darken(k);
  };
  machines.forEach((m) => m.frame(0));
  await renderer.compileAsync(scene, camera);
  relight();

  return {
    goTo(place, instantly) {
      follow.target = clamp(place, 0, machines.length - 1);
      if (instantly) {
        follow.place = follow.target;
        follow.velocity = 0;
      }
    },
    act(track, value = "") {
      machines[track + 1].act(value);
    },
    choose(track) {
      wheel.choose(track);
    },
    point(x, y) {
      lean.toX = x;
      lean.toY = y;
      machines.forEach((m, i) => {
        if (seen(i)) m.point?.(x, y);
      });
    },
    darken(to, instantly) {
      if (instantly) {
        light.dark = to;
        relight();
      } else animate(light, { dark: to, duration: 1000, ease: "inOut(3)", onUpdate: relight });
    },
    get place() {
      return follow.place;
    },
    start,
    stop,
    dispose() {
      stop();
      sizes.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      scene.environment?.dispose();
      key.dispose();
      rim.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) {
            m.map?.dispose();
            m.dispose();
          }
          if (o instanceof THREE.InstancedMesh) o.dispose();
        }
      });
      renderer.dispose();
    },
  };
}
