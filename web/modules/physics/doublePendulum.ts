const G = 9.8;
type State = readonly [a1: number, a2: number, w1: number, w2: number];

/** Two equal arms and weights, one hung from the other, stepped by the fourth-order Runge-Kutta method. */
export function createDoublePendulum(a1: number, a2: number) {
  let s: State = [a1, a2, 0, 0];
  return {
    get angles() {
      return [s[0], s[1]] as const;
    },
    /** Kinetic and potential energy together. Without friction it never changes. */
    get energy() {
      const [p, q, u, v] = s;
      return u * u + (v * v) / 2 + u * v * Math.cos(p - q) - G * (2 * Math.cos(p) + Math.cos(q));
    },
    step(dt: number) {
      const k1 = slope(s);
      const k2 = slope(along(s, k1, dt / 2));
      const k3 = slope(along(s, k2, dt / 2));
      const k4 = slope(along(s, k3, dt));
      s = s.map(
        (x, i) => x + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]),
      ) as unknown as State;
    },
  };
}
const along = (s: State, k: State, h: number) => s.map((x, i) => x + k[i] * h) as unknown as State;
function slope([p, q, u, v]: State): State {
  const d = p - q;
  const c = Math.cos(d);
  const sin = Math.sin(d);
  const below = 2 - c * c;
  return [
    u,
    v,
    (-2 * G * Math.sin(p) + G * Math.sin(q) * c - sin * (v * v + u * u * c)) / below,
    (2 * (G * Math.sin(p) * c - G * Math.sin(q)) + sin * (2 * u * u + v * v * c)) / below,
  ];
}
