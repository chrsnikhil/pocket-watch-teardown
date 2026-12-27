import { animate, spring } from "animejs";
import * as THREE from "three";
import { createBalance, weightsFor } from "@/modules/physics/balance";
import { createPendulum } from "@/modules/physics/pendulum";
import { type Kit, type Machine, part, pin, rod, type Say, turned } from "../kit";
import type { Colours } from "../tracks";

const HALF = 1.72;
const PIVOT = 1.62;
const HANG = 2.15;
const PAN = 0.86;
const FALL_FROM = 3.4;
const GRAVITY = 9.8;
const MASSES = [0.5, 1, 1.5, 2, 2.5];
const MOST = 4;
const READ = 0.75;
type Side = "left" | "right";
interface Item {
  mesh: THREE.Group;
  side: Side;
  mass: number;
  tall: number;
  x: number;
  z: number;
  y: number;
  speed: number;
  landed: boolean;
}

/** A shop scale. A parcel falls on one pan, then brass weights follow on the other until the beam is level. */
export function createScale(kit: Kit, paint: Colours, say: Say): Machine {
  const group = new THREE.Group();
  const beam = new THREE.Group();
  const balance = createBalance();
  group.rotation.y = -0.22;
  group.position.y = -0.05;
  part(
    group,
    turned(
      [1.02, -2.5],
      [1.02, -2.36],
      [0.9, -2.3],
      [0.5, -2.2],
      [0.17, -1.9],
      [0.12, -1.2],
      [0.16, -0.2],
      [0.1, 0],
      [0.1, PIVOT - 0.12],
      [0.2, PIVOT - 0.02],
      [0.001, PIVOT + 0.02],
    ),
    kit.brass,
  );
  part(
    group,
    turned([1.14, -2.62], [1.14, -2.5], [0.001, -2.5]),
    kit.paint(paint.deep, paint.glow, { night: 0.25 }),
  );
  beam.position.set(0, PIVOT, 0.02);
  group.add(beam);
  const outline = new THREE.Shape();
  outline.moveTo(-HALF - 0.05, 0.03);
  outline.quadraticCurveTo(-0.7, 0.07, 0, 0.24);
  outline.quadraticCurveTo(0.7, 0.07, HALF + 0.05, 0.03);
  outline.lineTo(HALF + 0.05, -0.03);
  outline.quadraticCurveTo(0.7, -0.05, 0, -0.1);
  outline.quadraticCurveTo(-0.7, -0.05, -HALF - 0.05, -0.03);
  part(
    beam,
    new THREE.ExtrudeGeometry(outline, {
      depth: 0.09,
      bevelSize: 0.012,
      bevelThickness: 0.012,
      bevelSegments: 2,
      curveSegments: 24,
    }).translate(0, 0, -0.045),
    kit.gold,
  );
  part(beam, pin(0.13, 0.3, 40), kit.steel);
  part(
    beam,
    new THREE.ConeGeometry(0.035, 1.25, 16).rotateX(Math.PI).translate(0, -0.66, 0.16),
    kit.paint(paint.base, paint.glow, { night: 1 }),
  );
  const card = part(
    group,
    new THREE.RingGeometry(1.1, 1.2, 48, 1, -Math.PI / 2 - 0.36, 0.72),
    kit.paint(paint.print, paint.glow, { day: 0.1, night: 0.4 }),
    0,
    PIVOT,
    0.14,
  );
  card.castShadow = false;
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.1;
    const tick = part(
      group,
      new THREE.BoxGeometry(0.012, i ? 0.06 : 0.12, 0.01),
      kit.black,
      Math.sin(a) * 1.15,
      PIVOT - Math.cos(a) * 1.15,
      0.16,
    );
    tick.rotation.z = a;
  }

  const sides = (["left", "right"] as const).map((side) => {
    const pan = new THREE.Group();
    const swing = createPendulum({ omega: 2.1, zeta: 0.12 });
    group.add(pan);
    part(
      pan,
      turned(
        [0.001, -HANG],
        [0.5, -HANG + 0.015],
        [PAN, -HANG + 0.16],
        [PAN + 0.03, -HANG + 0.15],
        [0.52, -HANG - 0.03],
        [0.001, -HANG - 0.05],
      ),
      kit.gold,
    );
    part(pan, pin(0.06, 0.18), kit.steel);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const to = new THREE.Vector3(Math.cos(a) * PAN, -HANG + 0.16, Math.sin(a) * PAN);
      const chain = part(pan, rod(0.011, to.length(), 8), kit.brass);
      chain.position.copy(to).multiplyScalar(0.5);
      chain.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.normalize());
    }
    return { side, pan, swing, sign: side === "left" ? -1 : 1 };
  });
  const surface = (s: Side) => {
    const { pan } = sides[s === "left" ? 0 : 1];
    return pan.position.y - HANG + 0.05;
  };

  const box = kit.paint(paint.base, paint.glow, { night: 0.5, roughness: 0.6 });
  const tape = kit.paint(paint.print, "#fff3dc", { night: 0.8 });
  const items: Item[] = [];
  const queue: { after: number; mass: number }[] = [];
  let clock = 0;
  let clearing = false;
  function parcel(mass: number) {
    const mesh = new THREE.Group();
    const s = 0.3 + 0.17 * Math.cbrt(mass);
    part(mesh, new THREE.BoxGeometry(s, s * 0.8, s), box, 0, s * 0.4);
    part(mesh, new THREE.BoxGeometry(s * 1.015, s * 0.815, s * 0.16), tape, 0, s * 0.4);
    part(mesh, new THREE.BoxGeometry(s * 0.16, s * 0.815, s * 1.015), tape, 0, s * 0.4);
    mesh.rotation.y = 0.3 + items.length;
    return { mesh, tall: s * 0.8 };
  }
  function weight(mass: number) {
    const mesh = new THREE.Group();
    const r = 0.115 + 0.045 * mass;
    const h = 0.17 + 0.09 * mass;
    part(
      mesh,
      turned(
        [0.001, 0],
        [r, 0],
        [r, h],
        [r * 0.7, h + 0.02],
        [r * 0.3, h + 0.04],
        [r * 0.3, h + 0.08],
        [r * 0.52, h + 0.12],
        [r * 0.36, h + 0.18],
        [0.001, h + 0.19],
      ),
      kit.brass,
    );
    return { mesh, tall: h };
  }
  function drop(side: Side, mass: number) {
    const n = items.filter((i) => i.side === side).length;
    const made = side === "left" ? parcel(mass) : weight(mass);
    const [x, z] =
      side === "left"
        ? [
            [-0.3, 0.2],
            [0.32, -0.16],
            [0.28, 0.42],
            [-0.26, -0.36],
          ][n]
        : [((n % 4) - 1.5) * 0.36, (((n / 4) | 0) - 1) * -0.4 + 0.1];
    group.add(made.mesh);
    items.push({ ...made, side, mass, x, z, y: FALL_FROM, speed: 0, landed: false });
  }
  const total = (side: Side) => items.reduce((sum, i) => sum + (i.side === side ? i.mass : 0), 0);
  function add() {
    const mass = MASSES[(Math.random() * MASSES.length) | 0];
    drop("left", mass);
    let after = 1.25;
    for (const w of weightsFor(mass)) {
      queue.push({ after: clock + after, mass: w });
      after += READ;
    }
    say(`A parcel of ${mass} kg. Now the weights.`);
  }

  return {
    group,
    step(dt) {
      clock += dt;
      balance.step(dt);
      if (queue.length && clock >= queue[0].after) {
        drop("right", queue[0].mass);
        queue.shift();
      }
      for (const i of items) {
        if (i.landed) continue;
        i.speed += GRAVITY * dt;
        i.y -= i.speed * dt;
        if (i.y > surface(i.side) || clearing) continue;
        i.landed = true;
        balance.land(i.side, i.mass, Math.min(3, i.speed) * 0.35);
        sides[i.side === "left" ? 0 : 1].swing.push((i.x > 0 ? -1 : 1) * 0.1 * i.mass);
        const left = total("left");
        if (!queue.length && left && left === total("right") && items.every((x) => x.landed)) {
          const n = items.filter((x) => x.side === "left").length;
          say(`${n === 1 ? "1 parcel" : `${n} parcels`}, ${left} kg. The beam is level.`);
        }
      }
      for (const s of sides) s.swing.step(dt);
    },
    frame() {
      const a = balance.angle;
      beam.rotation.z = a;
      for (const { pan, swing, sign } of sides) {
        pan.position.set(Math.cos(a) * HALF * sign, PIVOT + Math.sin(a) * HALF * sign, 0.02);
        pan.rotation.z = swing.angle;
      }
      for (const i of items) {
        const s = sides[i.side === "left" ? 0 : 1];
        const tilt = i.landed ? s.pan.rotation.z : 0;
        i.mesh.position.set(
          s.pan.position.x + i.x + Math.sin(tilt) * HANG,
          i.landed ? surface(i.side) : i.y,
          s.pan.position.z + i.z,
        );
        if (i.landed) i.mesh.rotation.z = tilt;
      }
    },
    enter() {
      animate(group.scale, {
        x: [0.8, 1],
        y: [0.8, 1],
        z: [0.8, 1],
        ease: spring({ stiffness: 90, damping: 11 }),
      });
      if (!items.length) add();
    },
    act() {
      if (clearing) return;
      if (items.filter((i) => i.side === "left").length < MOST) return add();
      clearing = true;
      queue.length = 0;
      say("All delivered. The next customer, please.");
      animate(
        items.map((i) => i.mesh.scale),
        {
          x: 0.001,
          y: 0.001,
          z: 0.001,
          duration: 380,
          ease: "in(3)",
          onComplete: () => {
            for (const i of items) {
              group.remove(i.mesh);
              i.mesh.traverse((o) => {
                if (o instanceof THREE.Mesh) o.geometry.dispose();
              });
            }
            items.length = 0;
            balance.loads.left = balance.loads.right = 0;
            clearing = false;
            add();
          },
        },
      );
    },
  };
}
