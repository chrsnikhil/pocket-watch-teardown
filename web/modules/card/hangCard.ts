import { animate, spring } from "animejs";
import * as THREE from "three";
import { createLanyard } from "@/modules/physics/lanyard";
import { createStepper } from "@/modules/physics/stepper";
import { studioEnvironment } from "@/modules/watch/materials";
import { CARD } from "./draw";

const WIDTH = 2;
const HEIGHT = (WIDTH * CARD.height) / CARD.width;
const THICK = 0.035;
const CLIP = 0.24;
const LENGTH = 3;
const SAMPLES = 48;
const RIBBON = 0.17;
const CENTRE = -(LENGTH + CLIP + HEIGHT / 2);

export interface HangingCard {
  setFaces(front: HTMLCanvasElement, back: HTMLCanvasElement): void;
  flip(): void;
  dispose(): void;
}

/** The card on its ribbon. Pull it, throw it, tap it to turn it over. */
export function hangCard(
  canvas: HTMLCanvasElement,
  { onLost, onFlip }: { onLost: () => void; onFlip: (back: boolean) => void },
): HangingCard {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = THREE.NoToneMapping; // the card's colours are already finished artwork
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
  scene.environment = studioEnvironment(renderer);
  scene.environmentIntensity = 0.35;
  const light = new THREE.DirectionalLight(0xfff2e2, 1.1);
  scene.add(light, new THREE.AmbientLight(0xffffff, 1.9));

  // The artwork shows its own exact colours; only the lacquer over it answers to light
  const sheet = cardShape();
  const faces = [0, 1].map((side) => {
    const material = new THREE.MeshPhysicalMaterial({
      color: 0x000000,
      emissive: 0xffffff,
      roughness: 1,
      specularIntensity: 0,
      clearcoat: 0.55,
      clearcoatRoughness: 0.12,
    });
    const mesh = new THREE.Mesh(sheet, material);
    mesh.position.z = side ? -THICK / 2 : THICK / 2;
    mesh.rotation.y = side ? Math.PI : 0;
    return mesh;
  });
  const metal = new THREE.MeshStandardMaterial({ color: 0xe2b56a, metalness: 1, roughness: 0.25 });
  const edge = new THREE.Mesh(
    new THREE.ExtrudeGeometry(outline(), {
      depth: THICK - 0.004,
      bevelEnabled: false,
      curveSegments: 10,
    }).translate(0, 0, -(THICK - 0.004) / 2),
    metal,
  );
  const body = new THREE.Group();
  const turn = new THREE.Group();
  const hook = new THREE.Group();
  body.position.y = -CLIP / 2;
  body.add(...faces, edge);
  hook.position.y = (HEIGHT + CLIP) / 2;
  hook.add(
    new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.02, 12, 32).translate(0, -0.06, 0), metal),
    new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.07).translate(0, 0.05, 0), metal),
    new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.15, 0.06).translate(0, -0.19, 0), metal),
  );
  turn.add(body, hook);
  scene.add(turn);

  const ribbon = new THREE.BufferGeometry();
  const across = new Float32Array(SAMPLES * 6);
  const uv = new Float32Array(SAMPLES * 4);
  const index: number[] = [];
  for (let i = 0; i < SAMPLES; i++) {
    const v = (1 - i / (SAMPLES - 1)) * 4.4;
    uv.set([0, v, 1, v], i * 4);
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  }
  ribbon.setAttribute("position", new THREE.BufferAttribute(across, 3));
  ribbon.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  ribbon.setIndex(index);
  const weave = ribbonTexture();
  const cloth = new THREE.MeshStandardMaterial({
    map: weave,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const strap = new THREE.Mesh(ribbon, cloth);
  strap.frustumCulled = false;
  scene.add(strap);

  const lanyard = createLanyard({
    points: 14,
    length: LENGTH,
    card: { w: WIDTH, h: HEIGHT + CLIP },
  });
  lanyard.push({ x: 2.4, y: 0, z: 1.2 });
  const simulate = createStepper(480, (dt) => lanyard.step(dt));
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 14 }, () => new THREE.Vector3()));
  const side = new THREE.Vector3();
  const at = new THREE.Vector3();
  const spin = { y: 0 };
  let back = false;

  function shape() {
    const { points, card } = lanyard;
    curve.points.forEach((p, i) => p.set(points[i * 3], points[i * 3 + 1], points[i * 3 + 2]));
    turn.position.set(card.x, card.y, card.z);
    body.rotation.y = hook.rotation.y = spin.y;
    turn.quaternion.fromArray(card.quaternion);
    side.set(1, 0, 0).applyQuaternion(turn.quaternion);
    for (let i = 0; i < SAMPLES; i++) {
      const s = i / (SAMPLES - 1);
      const w = RIBBON / 2;
      curve.getPoint(s, at);
      const x = (1 - s + side.x * s) * w;
      const y = side.y * s * w;
      const z = side.z * s * w;
      across.set([at.x - x, at.y - y, at.z - z, at.x + x, at.y + y, at.z + z], i * 6);
    }
    ribbon.attributes.position.needsUpdate = true;
    ribbon.computeVertexNormals();
  }

  const resize = () => {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    const aspect = w / h;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    const tall = Math.max(HEIGHT / 0.7, WIDTH / 0.68 / aspect);
    camera.aspect = aspect;
    camera.position.set(0, CENTRE + tall * 0.07, tall / 2 / Math.tan((14 * Math.PI) / 180));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    settled = "";
  };

  // light follows the pointer across the clearcoat
  const aim = { x: 0.3, y: 0.4 };
  const lit = { ...aim };
  let frame = 0;
  let last = 0;
  let settled = "";
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
    last = now;
    simulate(dt);
    const ease = 1 - Math.exp(-dt * 6);
    lit.x += (aim.x - lit.x) * ease;
    lit.y += (aim.y - lit.y) * ease;
    const { card } = lanyard;
    const pose = [card.x, card.y, card.z, ...card.quaternion, spin.y, lit.x, lit.y]
      .map((v) => v.toFixed(4))
      .join();
    if (pose === settled) return; // a card at rest costs nothing to show
    settled = pose;
    shape();
    light.position.set(lit.x * 5, CENTRE + lit.y * 5, 6);
    light.target.position.set(0, CENTRE, 0);
    light.target.updateMatrixWorld();
    scene.environmentRotation.set(lit.y * 0.35, lit.x * 0.8, 0);
    renderer.render(scene, camera);
  };

  const off = new AbortController();
  const { signal } = off;
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hit = new THREE.Vector3();
  const hold = new THREE.Vector3();
  const point = (x: number, y: number) => {
    const r = canvas.getBoundingClientRect();
    const nx = ((x - r.left) / r.width) * 2 - 1;
    const ny = 1 - ((y - r.top) / r.height) * 2;
    aim.x = Math.max(-1, Math.min(1, nx));
    aim.y = Math.max(-1, Math.min(1, ny));
    ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
  };
  const onCard = (x: number, y: number) => {
    point(x, y);
    return ray.intersectObjects([edge, ...faces]).length > 0;
  };
  let held = -1;
  let travelled = 0;
  let from = { x: 0, y: 0 };
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (held >= 0 || !onCard(e.clientX, e.clientY)) return;
      held = e.pointerId;
      travelled = 0;
      from = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(held);
      canvas.dataset.held = "true";
      ray.ray.intersectPlane(plane, hit);
      const n = curve.points.length - 1;
      hold.copy(curve.points[n]).sub(hit);
      lanyard.grab();
    },
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      point(e.clientX, e.clientY);
      if (e.pointerId !== held) return;
      travelled = Math.max(travelled, Math.hypot(e.clientX - from.x, e.clientY - from.y));
      if (ray.ray.intersectPlane(plane, hit)) lanyard.move(hit.add(hold));
    },
    { signal },
  );
  const letGo = (e: PointerEvent) => {
    if (e.pointerId !== held) return;
    held = -1;
    delete canvas.dataset.held;
    lanyard.release();
    if (e.type === "pointerup" && travelled < 6) flip();
  };
  canvas.addEventListener("pointerup", letGo, { signal });
  canvas.addEventListener("pointercancel", letGo, { signal });
  // on a phone, a finger on the card moves the card; a finger beside it scrolls the page
  canvas.addEventListener(
    "touchstart",
    (e) => {
      const t = e.changedTouches[0];
      if (onCard(t.clientX, t.clientY)) e.preventDefault();
    },
    { passive: false, signal },
  );
  canvas.addEventListener(
    "webglcontextlost",
    (e) => {
      e.preventDefault();
      stop();
      onLost();
    },
    { signal },
  );

  function flip() {
    back = !back;
    onFlip(back);
    animate(spin, {
      y: Math.PI * (Math.round(spin.y / Math.PI) + 1),
      ease: spring({ bounce: 0.32, duration: 700 }),
    });
    lanyard.push({ x: 0, y: 0, z: 1.6 });
  }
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
  let onScreen = false;
  const show = () => (onScreen && !document.hidden ? start() : stop()); // it waits, still, until the reader scrolls to it
  document.addEventListener("visibilitychange", show, { signal });
  const sight = new IntersectionObserver(
    (seen) => {
      onScreen = seen[seen.length - 1].isIntersecting;
      show();
    },
    { rootMargin: "200px" },
  );
  sight.observe(canvas);
  signal.addEventListener("abort", () => sight.disconnect());
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  resize();
  shape();

  const release = (m: THREE.MeshPhysicalMaterial) => {
    m.emissiveMap?.dispose();
    m.emissiveMap = null;
  };
  return {
    setFaces(front, reverse) {
      [front, reverse].forEach((picture, i) => {
        const map = new THREE.CanvasTexture(picture);
        map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = 8;
        release(faces[i].material);
        faces[i].material.emissiveMap = map;
        faces[i].material.needsUpdate = true;
      });
      settled = "";
    },
    flip,
    dispose() {
      off.abort();
      stop();
      sizes.disconnect();
      for (const f of faces) {
        release(f.material);
        f.material.dispose();
      }
      sheet.dispose();
      edge.geometry.dispose();
      metal.dispose();
      ribbon.dispose();
      weave.dispose();
      cloth.dispose();
      hook.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      scene.environment?.dispose();
      renderer.dispose();
    },
  };
}

function outline() {
  const x = -WIDTH / 2;
  const y = -HEIGHT / 2;
  const r = 0.11;
  const s = new THREE.Shape();
  s.moveTo(x + r, y);
  s.lineTo(-x - r, y);
  s.absarc(-x - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(-x, -y - r);
  s.absarc(-x - r, -y - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, -y);
  s.absarc(x + r, -y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}
function cardShape() {
  const g = new THREE.ShapeGeometry(outline(), 10);
  const { position, uv } = g.attributes;
  for (let i = 0; i < position.count; i++)
    uv.setXY(i, position.getX(i) / WIDTH + 0.5, position.getY(i) / HEIGHT + 0.5);
  return g;
}
function ribbonTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1d1a17";
  g.fillRect(0, 0, 64, 256);
  g.fillStyle = "#e2b56a";
  g.fillRect(3, 0, 3, 256);
  g.fillRect(58, 0, 3, 256);
  g.translate(32, 128);
  g.rotate(-Math.PI / 2);
  g.font = '600 30px "Space Grotesk", system-ui, sans-serif';
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("Web Works", 0, 1);
  const t = new THREE.CanvasTexture(c);
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
