import { clamp, torque } from "./mainspring";

const STIFFNESS = 900;
const DAMPING = 42;

export interface Crown {
  readonly angle: number;
  readonly clicks: number;
  readonly wind: number;
  drag(delta: number): void;
  release(): void;
  step(dt: number): void;
}

/** A winding crown on a ratchet: it only winds forwards, holds every click, and gets stiffer as the spring fills. */
export function createCrown({ teeth, turns }: { teeth: number; turns: number }): Crown {
  const tooth = (Math.PI * 2) / teeth;
  const last = Math.round(teeth * turns);
  let angle = 0;
  let velocity = 0;
  let clicks = 0;
  let held = false;
  return {
    get angle() {
      return angle;
    },
    get clicks() {
      return clicks;
    },
    get wind() {
      return clicks / last;
    },
    drag(delta) {
      if (!Number.isFinite(delta)) return;
      held = true;
      velocity = 0;
      angle = clamp(
        angle + delta * (1 - 0.35 * torque(clicks / last)),
        clicks * tooth,
        last * tooth,
      );
      clicks = Math.min(last, Math.floor(angle / tooth + 1e-9));
    },
    release() {
      held = false;
    },
    step(dt) {
      if (held) return;
      const rest = clicks * tooth;
      velocity += ((rest - angle) * STIFFNESS - velocity * DAMPING) * dt;
      angle += velocity * dt;
      if (angle < rest) {
        angle = rest;
        velocity *= -0.25;
      } // the click catches the tooth with a small bounce
    },
  };
}
