import * as THREE from "three";

const lin = (r: number, g: number, b: number) =>
  new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
export const GOLD = lin(1.0, 0.77, 0.34);
/** The green of luminous paint after it has been in the light. */
export const LUME = lin(0.2, 1, 0.52);
const RUBY_LIGHT = lin(0.22, 0, 0.012);
const RHODIUM = lin(0.8, 0.8, 0.79);
const STEEL = lin(0.63, 0.62, 0.6);
const GILT = lin(0.92, 0.66, 0.33);

const TEXTURES = ["brushed", "cotes", "graining", "guilloche", "perlage", "sunburst"]
  .flatMap((n) => [`${n}_n`, `${n}_r`])
  .concat("dial_albedo", "dial_normal", "dial_rough");

type Brushing = "radial" | "circular" | "linear";

/** Direction maps for brushed metal (RG = direction, B = strength), centred on each part. */
function brushing(kind: Brushing, degrees = 0): THREE.DataTexture {
  const S = 256;
  const data = new Uint8Array(S * S * 4);
  const angle = (degrees * Math.PI) / 180;
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const u = (i + 0.5) / S - 0.5;
      const v = (j + 0.5) / S - 0.5;
      const r = Math.hypot(u, v) || 1;
      const [x, y] =
        kind === "radial"
          ? [u / r, v / r]
          : kind === "circular"
            ? [-v / r, u / r]
            : [Math.cos(angle), -Math.sin(angle)];
      data.set([(x * 0.5 + 0.5) * 255, (y * 0.5 + 0.5) * 255, 255, 255], (j * S + i) * 4);
    }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** Faint haze and hairline scratches for the gold case, like any real one under a lens. */
function wearMap(): THREE.CanvasTexture {
  const S = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = S;
  const c = canvas.getContext("2d")!;
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tiled = (draw: (ox: number, oy: number) => void) => {
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) draw(ox, oy);
  };
  c.fillStyle = "rgb(30,30,30)";
  c.fillRect(0, 0, S, S);
  for (let i = 0; i < 40; i++) {
    const x = r() * S;
    const y = r() * S;
    const rad = 40 + r() * 140;
    const a = 0.15 + r() * 0.2;
    tiled((ox, oy) => {
      const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      g.addColorStop(0, `rgba(70,70,70,${a})`);
      g.addColorStop(1, "rgba(70,70,70,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, S, S);
    });
  }
  c.lineCap = "round";
  for (let i = 0; i < 260; i++) {
    const x = r() * S;
    const y = r() * S;
    const a = r() * Math.PI * 2;
    const len = 20 + r() ** 2 * 300;
    const tone = 90 + r() * 80;
    c.strokeStyle = `rgba(${tone},${tone},${tone},${0.25 + r() * 0.5})`;
    c.lineWidth = 0.6 + r() * 1.2;
    tiled((ox, oy) => {
      c.beginPath();
      c.moveTo(x + ox, y + oy);
      c.quadraticCurveTo(
        x + ox + Math.cos(a + 0.3) * len * 0.5,
        y + oy + Math.sin(a + 0.3) * len * 0.5,
        x + ox + Math.cos(a) * len,
        y + oy + Math.sin(a) * len,
      );
      c.stroke();
    });
  }
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 1);
  t.anisotropy = 8;
  return t;
}

/** Materials are named in Blender and tuned here. Each is made once, when a part first needs it. */
export function createMaterials(texturePath: string, manager: THREE.LoadingManager) {
  // Bitmaps are unpacked off the main thread; a plain image would be unpacked during its first upload to the GPU
  const loader = new THREE.ImageBitmapLoader(manager).setPath(texturePath);
  loader.setOptions({
    imageOrientation: "none",
    premultiplyAlpha: "none",
    colorSpaceConversion: "none",
  });
  const bitmaps = new Map<string, Promise<ImageBitmap>>();
  const pending: Promise<unknown>[] = [];
  const bitmap = (name: string) => {
    if (!bitmaps.has(name)) bitmaps.set(name, loader.loadAsync(`${name}.webp`));
    return bitmaps.get(name)!;
  };
  for (const name of TEXTURES) bitmap(name).catch(() => {}); // fetched alongside the model, not after it
  const textures = new Map<string, THREE.Texture>();
  const made = new Map<string, THREE.Material>();

  const tex = (name: string, { srgb = false, repeat = false } = {}) => {
    const key = `${name}|${srgb}|${repeat}`;
    let t = textures.get(key);
    if (!t) {
      const made = (t = new THREE.Texture());
      pending.push(
        bitmap(name).then((image) => {
          made.image = image;
          made.needsUpdate = true;
        }),
      );
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = 8;
      t.flipY = false;
      if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      textures.set(key, t);
    }
    return t;
  };
  const brush = (kind: Brushing, degrees = 0) => {
    const key = `brush|${kind}|${degrees}`;
    if (!textures.has(key)) textures.set(key, brushing(kind, degrees));
    return textures.get(key)!;
  };
  // glTF UVs run top-down, so the normal map's green channel is negated
  const finish = (
    name: string,
    depth: number,
    { rough = true, repeat = false } = {},
  ): THREE.MeshStandardMaterialParameters => ({
    normalMap: tex(`${name}_n`, { repeat }),
    normalScale: new THREE.Vector2(depth, -depth),
    ...(rough ? { roughnessMap: tex(`${name}_r`, { repeat }), roughness: 1 } : {}),
  });
  const standard = (p: THREE.MeshStandardMaterialParameters) =>
    new THREE.MeshStandardMaterial({ metalness: 1, ...p });
  const physical = (p: THREE.MeshPhysicalMaterialParameters) =>
    new THREE.MeshPhysicalMaterial({ metalness: 1, ...p });

  const recipes: Record<string, () => THREE.Material> = {
    gold_case: () => standard({ color: GOLD, roughness: 1, roughnessMap: wearMap() }),
    gold_satin: () =>
      physical({
        color: GOLD,
        ...finish("graining", 0.5, { rough: false }),
        roughness: 0.2,
        anisotropy: 0.8,
        anisotropyMap: brush("circular"),
      }),
    gold_guilloche: () => physical({ color: GOLD, ...finish("guilloche", 0.45) }),
    plate_perlage: () => standard({ color: RHODIUM, ...finish("perlage", 0.22, { repeat: true }) }),
    bridge_cotes: () =>
      physical({
        color: RHODIUM,
        ...finish("cotes", 1),
        anisotropy: 0.75,
        anisotropyMap: brush("linear", 30),
      }),
    rhodium: () => standard({ color: RHODIUM, roughness: 0.2 }),
    gilt: () =>
      physical({
        color: GILT,
        ...finish("graining", 0.8),
        anisotropy: 0.7,
        anisotropyMap: brush("circular"),
      }),
    gilt_fill: () => standard({ color: lin(1, 0.68, 0.22), roughness: 0.22 }),
    steel: () => standard({ color: lin(0.72, 0.72, 0.72), roughness: 0.17 }),
    steel_satin: () => standard({ color: STEEL, ...finish("brushed", 0.8, { repeat: true }) }),
    steel_sunburst: () =>
      physical({
        color: STEEL,
        ...finish("sunburst", 0.8),
        anisotropy: 0.85,
        anisotropyMap: brush("radial"),
      }),
    steel_dark: () => standard({ color: lin(0.12, 0.12, 0.13), roughness: 0.32 }),
    // heat-blued steel: a mirror under a thin oxide film, violet at grazing angles
    blued: () =>
      physical({
        color: lin(0.012, 0.035, 0.16),
        roughness: 0.2,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        iridescence: 0.35,
        iridescenceIOR: 1.9,
        iridescenceThicknessMinimum: 330,
        iridescenceThicknessMaximum: 360,
      }),
    ruby: () =>
      physical({
        color: lin(0.3, 0, 0.015),
        metalness: 0,
        roughness: 0.03,
        ior: 1.76,
        clearcoat: 1,
        clearcoatRoughness: 0.01,
        emissive: RUBY_LIGHT,
        sheen: 0.6,
        sheenRoughness: 0.3,
        sheenColor: lin(1, 0.12, 0.2),
      }),
    balance: () => standard({ color: lin(0.77, 0.58, 0.35), roughness: 0.26 }),
    enamel: () => {
      const map = tex("dial_albedo", { srgb: true });
      return physical({
        map,
        emissive: 0xffffff,
        emissiveMap: map,
        emissiveIntensity: 0.16,
        roughnessMap: tex("dial_rough"),
        normalMap: tex("dial_normal"),
        normalScale: new THREE.Vector2(0.8, -0.8),
        metalness: 0,
        roughness: 1,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
      });
    },
    // crystal: only its reflections, added on top, so it costs no second render
    glass: () =>
      standard({
        color: 0x000000,
        metalness: 0,
        roughness: 0.02,
        envMapIntensity: 1.3,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    lacquer: () =>
      physical({ color: lin(0.015, 0.014, 0.013), metalness: 0, roughness: 0.3, clearcoat: 0.6 }),
    brass: () => standard({ color: lin(0.86, 0.6, 0.3), roughness: 0.38 }),
  };

  return {
    get(name: string): THREE.Material | null {
      const base = name.replace(/\.\d+$/, "");
      if (!(base in recipes)) return null;
      let m = made.get(base);
      if (!m) {
        m = recipes[base]();
        if (base !== "glass") m.vertexColors = true;
        made.set(base, m);
      } // baked ambient occlusion
      return m;
    },
    /** 0 is a lit studio, 1 is a dark room in which the dial and the jewels give off light. */
    glow(k: number) {
      const dial = made.get("enamel") as THREE.MeshPhysicalMaterial | undefined;
      const ruby = made.get("ruby") as THREE.MeshPhysicalMaterial | undefined;
      dial?.emissive.set(0xffffff).lerp(LUME, k);
      if (dial) dial.emissiveIntensity = 0.16 + 1.05 * k;
      ruby?.emissive.copy(RUBY_LIGHT).lerp(LUME, k * 0.85);
    },
    /** Resolves when every texture in use is unpacked. */
    ready: async () => {
      await Promise.all(pending);
      return [...textures.values()];
    },
    dispose() {
      for (const t of textures.values()) t.dispose();
      for (const b of bitmaps.values())
        b.then(
          (image) => image.close(),
          () => {},
        );
      for (const m of made.values()) m.dispose();
    },
  };
}

/** A photo studio baked into an environment map: soft boxes with graded edges, dark walls. */
export function studioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const c = canvas.getContext("2d")!;
  const g = c.createRadialGradient(128, 128, 10, 128, 128, 128);
  g.addColorStop(0, "#fff");
  g.addColorStop(0.55, "#e8e8e8");
  g.addColorStop(0.85, "#7a7a7a");
  g.addColorStop(1, "#000");
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  const soft = new THREE.CanvasTexture(canvas);
  soft.colorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060606);
  const plane = new THREE.PlaneGeometry(1, 1);
  const used: THREE.Material[] = [];
  const panel = (
    w: number,
    h: number,
    power: number,
    at: [number, number, number],
    tint = 0xffffff,
  ) => {
    const m = new THREE.MeshBasicMaterial({
      map: soft,
      color: new THREE.Color(tint).multiplyScalar(power),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(plane, m);
    mesh.scale.set(w, h, 1);
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
    used.push(m);
  };
  panel(90, 60, 5, [0, 60, 18]);
  panel(60, 80, 7, [-62, 24, 40], 0xfff0e0);
  panel(18, 90, 6, [64, 10, 10], 0xe4ecff);
  panel(70, 18, 3.5, [0, 34, -66]);
  panel(40, 26, 2.2, [20, -40, 52]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const map = pmrem.fromScene(scene, 0.02).texture;
  pmrem.dispose();
  plane.dispose();
  soft.dispose();
  for (const m of used) m.dispose();
  return map;
}
