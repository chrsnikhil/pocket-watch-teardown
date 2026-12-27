import * as THREE from "three";

const TURNS = 12.5;
const INNER = 0.62;
const OUTER = 3.55;
const Z = 2.38;
const HEIGHT = 0.12;
const HALF = 0.02;
const TAU = Math.PI * 2;

/** A flat steel ribbon whose coils breathe with the balance. Its inner end turns with the staff, its outer end is fixed. */
export function createHairspring(segmentsPerTurn: number) {
  const n = Math.round(TURNS * segmentsPerTurn);
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array((n + 1) * 12), 3).setUsage(
    THREE.DynamicDrawUsage,
  );
  const normal = new THREE.BufferAttribute(new Float32Array((n + 1) * 12), 3).setUsage(
    THREE.DynamicDrawUsage,
  );
  const index: number[] = [];
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 4; k++) {
      const a = i * 4;
      const b = a + 4;
      const j = (k + 1) % 4;
      index.push(a + k, b + k, b + j, a + k, b + j, a + j);
    }
  geometry.setAttribute("position", position);
  geometry.setAttribute("normal", normal);
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshPhysicalMaterial({
      color: 0x32363a,
      metalness: 1,
      roughness: 0.45,
      side: THREE.DoubleSide,
    }),
  );
  mesh.frustumCulled = false;
  mesh.castShadow = true;

  function update(theta: number, fullSwing: number) {
    const p = position.array;
    const q = normal.array;
    const breath = 0.05 * (theta / fullSwing);
    for (let i = 0, o = 0; i <= n; i++) {
      const s = i / n;
      const a = s * TURNS * TAU + theta * (1 - s);
      const r = (INNER + (OUTER - INNER) * s) * (1 + breath * Math.sin(Math.PI * s));
      const c = Math.cos(a);
      const d = Math.sin(a);
      for (let k = 0; k < 4; k++, o += 3) {
        const out = k === 1 || k === 2 ? 1 : -1;
        const up = k > 1 ? 1 : 0;
        const rr = r + out * HALF;
        p[o] = c * rr;
        p[o + 1] = d * rr;
        p[o + 2] = Z + up * HEIGHT;
        q[o] = c * out;
        q[o + 1] = d * out;
        q[o + 2] = up - 0.5;
      }
    }
    position.needsUpdate = normal.needsUpdate = true;
  }
  update(0, 1);
  return {
    mesh,
    update,
    dispose() {
      geometry.dispose();
      mesh.material.dispose();
    },
  };
}
