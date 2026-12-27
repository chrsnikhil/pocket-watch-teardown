import { torque } from "./mainspring";

export const BEATS_PER_SECOND = 5; // 18,000 an hour
export const FULL_AMPLITUDE = (270 * Math.PI) / 180;
const UNLOCK = (22 * Math.PI) / 180; // below this the balance cannot free the escape wheel
const OMEGA = Math.PI * BEATS_PER_SECOND;
const Q = 40; // lower than a real balance, so a dying watch is worth watching

const HALF_SWING_LOSS = 1 - Math.exp(-Math.PI / Q);
/** Energy per unit inertia given at each centre crossing, sized so that a full wind settles at 270 degrees. */
const IMPULSE = 0.5 * (OMEGA * FULL_AMPLITUDE * Math.exp(Math.PI / (4 * Q))) ** 2 * HALF_SWING_LOSS;

export interface Escapement {
  readonly theta: number;
  readonly omega: number;
  readonly beats: number;
  /** Swing at the last turning point, as a timing machine reads it. */
  readonly amplitude: number;
  readonly running: boolean;
  wind: number;
  step(dt: number): void;
  kick(omega: number): void;
}

/** Balance and hairspring as a damped oscillator, driven only by the mainspring's impulse at each crossing. */
export function createEscapement({ wind = 1 }: { wind?: number } = {}): Escapement {
  let theta = FULL_AMPLITUDE * Math.sqrt(torque(wind));
  let omega = 0;
  let beats = 0;
  let peak = theta;
  const swing = () => Math.hypot(theta, omega / OMEGA);
  const self = {
    wind,
    get theta() {
      return theta;
    },
    get omega() {
      return omega;
    },
    get beats() {
      return beats;
    },
    get amplitude() {
      return peak;
    },
    get running() {
      return swing() > UNLOCK;
    },
    kick(push: number) {
      omega += omega < 0 ? -push : push; // along the swing it still has, which a push the other way could cancel
    },
    step(dt: number) {
      const before = theta;
      const speed = omega;
      omega += (-OMEGA * OMEGA * theta - (OMEGA / Q) * omega) * dt;
      theta += omega * dt;
      if (speed * omega < 0) peak = Math.abs(theta);
      if (before * theta < 0 && swing() > UNLOCK) {
        // through the centre with enough swing to unlock
        beats++;
        omega = Math.sign(omega) * Math.sqrt(omega * omega + 2 * IMPULSE * torque(self.wind));
      }
    },
  };
  return self;
}
