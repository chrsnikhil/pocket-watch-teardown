import * as THREE from "three";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GOLD, type createMaterials } from "./materials";

export type Parts = Record<string, THREE.Object3D>;

export interface WatchModel {
  scene: THREE.Group;
  /** hang swings on the chain; root and mount are moved by the teardown timeline. */
  hang: THREE.Group;
  root: THREE.Group;
  mount: THREE.Group;
  chain: THREE.Group;
  parts: Parts;
  rotors: Parts;
  /** Extra layers inside a part, free for live movement on top of the timeline. */
  live: Record<string, THREE.Group>;
  dispose(): void;
}

const BOW_TOP = 41.2;

/** Loads the Blender model and rebuilds the frames it was made in: watch > movement > parts (slot_) > wheels (rotor_). */
export async function loadWatchModel(
  url: string,
  materials: ReturnType<typeof createMaterials>,
  manager: THREE.LoadingManager,
): Promise<WatchModel> {
  const draco = new DRACOLoader(manager).setDecoderPath("/draco/");
  const gltf = await new GLTFLoader(manager)
    .setDRACOLoader(draco)
    .loadAsync(url)
    .finally(() => draco.dispose());
  const group = (parent?: THREE.Object3D) => {
    const g = new THREE.Group();
    parent?.add(g);
    return g;
  };

  const scene = group();
  const hang = group(scene);
  const inner = group(hang);
  const root = group(inner);
  hang.position.y = BOW_TOP;
  inner.position.y = -BOW_TOP; // swing about the top of the bow
  const mount = group(root);
  const movement = group(mount);
  const front = group(movement);
  const chain = group(scene);
  movement.rotation.y = front.rotation.y = Math.PI; // the dial faces the viewer

  const frames: [string, THREE.Object3D][] = [
    ["MOVEMENT", movement],
    ["FRONT", front],
    ["CASE", root],
  ];
  const roots = frames.map(([name, parent]) => {
    const o = gltf.scene.getObjectByName(name);
    if (!o) throw new Error(`The watch model has no ${name}`);
    o.position.set(0, 0, 0);
    parent.add(o);
    return o;
  });

  const parts: Parts = {};
  const rotors: Parts = {};
  const live: Record<string, THREE.Group> = {};
  for (const r of roots)
    r.traverse((o) => {
      if (o.name.startsWith("slot_")) parts[o.name.slice(5)] = o;
      if (o.name.startsWith("rotor_")) rotors[o.name.slice(6)] = o;
      if (o instanceof THREE.Mesh) prepare(o, materials);
    });
  for (const p of Object.values(parts)) p.userData.home = p.position.clone();
  for (const r of roots) mergeSiblings(r);
  for (const [name, part] of Object.entries(parts)) {
    const layer = new THREE.Group();
    layer.add(...part.children);
    part.add(layer);
    live[name] = layer;
  }

  const links = 34;
  const link = new THREE.TorusGeometry(1.55, 0.42, 10, 28).scale(1, 1.55, 1);
  const chainMetal = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.18 });
  const curb = new THREE.InstancedMesh(link, chainMetal, links);
  const m = new THREE.Matrix4();
  const e = new THREE.Euler();
  for (let i = 0; i < links; i++)
    curb.setMatrixAt(
      i,
      m
        .makeRotationFromEuler(e.set(0, i % 2 ? Math.PI / 2 : 0, i % 2 ? 0.12 : -0.12))
        .setPosition(0, BOW_TOP + 1.6 + i * 3.25, 0),
    );
  curb.castShadow = true;
  curb.frustumCulled = false;
  chain.add(curb);

  return {
    scene,
    hang,
    root,
    mount,
    chain,
    parts,
    rotors,
    live,
    dispose() {
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      chainMetal.dispose();
      curb.dispose();
    },
  };
}

function prepare(mesh: THREE.Mesh, materials: ReturnType<typeof createMaterials>) {
  const { tangent, normal } = mesh.geometry.attributes;
  // a few degenerate triangles carry zero or NaN vectors, which would shade as black specks
  if (tangent)
    for (let i = 0; i < tangent.count; i++)
      if (!(Math.hypot(tangent.getX(i), tangent.getY(i), tangent.getZ(i)) > 1e-4))
        tangent.setXYZW(i, 1, 0, 0, 1);
  if (normal)
    for (let i = 0; i < normal.count; i++) {
      const l = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i));
      if (!(l > 1e-4)) normal.setXYZ(i, 0, 0, 1);
      else normal.setXYZ(i, normal.getX(i) / l, normal.getY(i) / l, normal.getZ(i) / l);
    }
  const source = mesh.material as THREE.Material;
  mesh.material = materials.get(source.name) ?? source;
  mesh.geometry.computeBoundingSphere();
  mesh.castShadow =
    !(mesh.material as THREE.Material).transparent &&
    (mesh.geometry.boundingSphere?.radius ?? 0) > 0.9;
  mesh.receiveShadow = true;
}

/** Parts move as whole groups, so siblings that share a material can be drawn in one call. */
function mergeSiblings(root: THREE.Object3D) {
  const parents = new Set<THREE.Object3D>();
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && o.parent) parents.add(o.parent);
  });
  for (const parent of parents) {
    const groups = new Map<string, THREE.Mesh[]>();
    for (const c of parent.children)
      if (c instanceof THREE.Mesh && c.children.length === 0) {
        const key = [
          (c.material as THREE.Material).uuid,
          Object.keys(c.geometry.attributes).sort().join(),
          !!c.geometry.index,
        ].join("|");
        groups.set(key, [...(groups.get(key) ?? []), c]);
      }
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const merged = mergeGeometries(
        list.map((c) => {
          c.updateMatrix();
          return c.geometry.clone().applyMatrix4(c.matrix);
        }),
        false,
      );
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, list[0].material);
      mesh.name = `${list[0].name}+${list.length - 1}`;
      mesh.castShadow = list.some((c) => c.castShadow);
      mesh.receiveShadow = true;
      for (const c of list) {
        parent.remove(c);
        c.geometry.dispose();
      }
      parent.add(mesh);
    }
  }
}
