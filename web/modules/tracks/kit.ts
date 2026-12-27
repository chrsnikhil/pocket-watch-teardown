import * as THREE from "three";
import { GOLD } from "@/modules/watch/materials";

/** One machine. The stage calls it only while it can be seen. */
export interface Machine {
  readonly group: THREE.Group;
  /** Moves the physics on by one fixed step. */
  step?(dt: number): void;
  /** Puts the parts where the physics says, once a picture. */
  frame(seconds: number): void;
  /** Plays when the machine comes to the middle of the screen. */
  enter(): void;
  /** What the reader's button, words or slider does. */
  act(value: string): void;
  /** Where the reader is pointing, -1 to 1 each way. */
  point?(x: number, y: number): void;
}
export type Say = (words: string) => void;

const lin = (r: number, g: number, b: number) =>
  new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
const metal = (color: THREE.Color, roughness: number) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness: 1 });

/** Materials and shapes that the machines share. */
export function createKit() {
  const painted: { material: THREE.MeshStandardMaterial; day: number; night: number }[] = [];
  let dark = 0;
  const light = (p: (typeof painted)[number]) => {
    p.material.emissiveIntensity = p.day + (p.night - p.day) * dark;
  };
  return {
    gold: metal(GOLD.clone().multiply(lin(0.94, 0.8, 0.62)), 0.27),
    brass: metal(lin(0.72, 0.43, 0.17), 0.33),
    steel: metal(lin(0.5, 0.51, 0.53), 0.24),
    black: metal(lin(0.05, 0.048, 0.045), 0.42),
    /** Glossy enamel that gives off `glow` in the dark theme. */
    paint(
      colour: string,
      glow: string,
      {
        day = 0,
        night = 0.75,
        roughness = 0.45,
        gloss = 0.35,
        map,
      }: {
        day?: number;
        night?: number;
        roughness?: number;
        gloss?: number;
        map?: THREE.Texture;
      } = {},
    ) {
      const material = new THREE.MeshPhysicalMaterial({
        color: colour,
        metalness: 0,
        roughness,
        clearcoat: gloss,
        clearcoatRoughness: 0.12,
        envMapIntensity: 0.55,
        emissive: glow,
        map: map ?? null,
        emissiveMap: map ?? null,
      });
      const entry = { material, day, night };
      painted.push(entry);
      light(entry);
      return material;
    },
    /** 0 is the studio, 1 is the dark room of the high-contrast theme. */
    darken(k: number) {
      dark = k;
      painted.forEach(light);
    },
    get dark() {
      return dark;
    },
  };
}
export type Kit = ReturnType<typeof createKit>;

/** Adds a part and returns it. */
export function part(
  to: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  to.add(mesh);
  return mesh;
}
export function many(
  to: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  count: number,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  to.add(mesh);
  return mesh;
}
export const rod = (radius: number, length: number, sides = 20) =>
  new THREE.CylinderGeometry(radius, radius, length, sides);
/** A rod whose axis points at the reader. */
export const pin = (radius: number, length: number, sides = 24) =>
  rod(radius, length, sides).rotateX(Math.PI / 2);
export const ring = (radius: number, thick: number, around = 96) =>
  new THREE.TorusGeometry(radius, thick, 12, around);
/** A turned part: pairs of radius and height, from the bottom up. */
export const turned = (...profile: [radius: number, height: number][]) =>
  new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    64,
  );

/** A gear wheel facing the reader. Two gears mesh when `2 * radius / teeth` is the same for both. */
export function gear(
  teeth: number,
  radius: number,
  thick: number,
  holes: { x: number; y: number; r: number }[] = [],
): THREE.BufferGeometry {
  const size = (2 * radius) / teeth;
  const tip = radius + size * 0.9;
  const root = radius - size * 1.1;
  const shape = new THREE.Shape();
  for (let i = 0; i < teeth; i++)
    for (const [at, r] of [
      [0.0, root],
      [0.16, root],
      [0.32, tip],
      [0.6, tip],
      [0.76, root],
    ] as const) {
      const a = ((i + at) / teeth) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i || at) shape.lineTo(x, y);
      else shape.moveTo(x, y);
    }
  shape.closePath();
  for (const h of holes)
    shape.holes.push(new THREE.Path().absarc(h.x, h.y, h.r, 0, Math.PI * 2, true));
  const bevel = Math.min(0.02, size * 0.12);
  return new THREE.ExtrudeGeometry(shape, {
    depth: thick - bevel * 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 24,
  }).translate(0, 0, -(thick - bevel * 2) / 2);
}

const at = new THREE.Vector3();
const turn = new THREE.Quaternion();
const size = new THREE.Vector3();
const matrix = new THREE.Matrix4();
const euler = new THREE.Euler();
/** Writes one copy of an instanced part. */
export function put(
  mesh: THREE.InstancedMesh,
  i: number,
  x: number,
  y: number,
  z: number,
  scale: number | readonly [number, number, number] = 1,
  rx = 0,
  ry = 0,
  rz = 0,
) {
  if (typeof scale === "number") size.setScalar(scale);
  else size.fromArray(scale);
  mesh.setMatrixAt(
    i,
    matrix.compose(at.set(x, y, z), turn.setFromEuler(euler.set(rx, ry, rz)), size),
  );
}
/** The same picture every time, unlike Math.random. */
export const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
