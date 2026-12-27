export interface Pendulum {
  readonly angle: number;
  readonly velocity: number;
  push(v: number): void;
  step(dt: number): void;
}

/** A damped pendulum with the true sine restoring force. */
export function createPendulum({ omega, zeta }: { omega: number; zeta: number }): Pendulum {
  let angle = 0;
  let velocity = 0;
  return {
    get angle() {
      return angle;
    },
    get velocity() {
      return velocity;
    },
    push(v) {
      velocity += v;
    },
    step(dt) {
      velocity += (-omega * omega * Math.sin(angle) - 2 * zeta * omega * velocity) * dt;
      angle += velocity * dt;
    },
  };
}
