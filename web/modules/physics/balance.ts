const GRAVITY = 9.8;
const ARM = 1;
const BEAM = 1.6;
const HANG = 0.42;
const DRAG = 3.4; // metres and kilograms; HANG is how far the beam's own weight sits below the knife edge

/** A beam on a knife edge with a load at each end. Its own weight, below the edge, is what brings it back to level. */
export function createBalance() {
  let angle = 0;
  let velocity = 0;
  const loads = { left: 0, right: 0 };
  return {
    loads,
    /** Positive when the left side is down. */
    get angle() {
      return angle;
    },
    get velocity() {
      return velocity;
    },
    /** Where the beam comes to rest with these loads. */
    get resting() {
      return Math.atan(((loads.left - loads.right) * ARM) / (BEAM * HANG));
    },
    /** A load of `mass` lands on one side at `speed`. */
    land(side: "left" | "right", mass: number, speed: number) {
      loads[side] += mass;
      velocity += ((side === "left" ? 1 : -1) * mass * speed * ARM * Math.cos(angle)) / inertia();
    },
    step(dt: number) {
      const torque =
        GRAVITY *
          ((loads.left - loads.right) * ARM * Math.cos(angle) - BEAM * HANG * Math.sin(angle)) -
        DRAG * velocity;
      velocity += (torque / inertia()) * dt;
      angle += velocity * dt;
      const most = 0.34;
      if (Math.abs(angle) > most) {
        angle = Math.sign(angle) * most;
        velocity *= -0.2;
      } // the beam meets its stop
    },
  };
  function inertia() {
    return 0.55 + (loads.left + loads.right) * ARM * ARM;
  }
}

export const WEIGHTS = [2, 1, 0.5] as const;
/** The fewest brass weights that match a mass, largest first. */
export function weightsFor(mass: number): number[] {
  const used: number[] = [];
  for (const w of WEIGHTS)
    while (mass >= w - 1e-9) {
      used.push(w);
      mass -= w;
    }
  return used;
}
