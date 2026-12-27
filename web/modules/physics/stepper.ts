const MAX_FRAME = 0.1;

/** Runs a simulation at a fixed rate, so it behaves the same on a 30 Hz and a 144 Hz screen. */
export function createStepper(hz: number, step: (dt: number) => void): (elapsed: number) => void {
  const dt = 1 / hz;
  let owed = 0;
  return (elapsed) => {
    if (!(elapsed > 0)) return; // also rejects NaN
    owed = Math.min(owed + elapsed, MAX_FRAME); // after a long sleep, carry on calmly instead of catching up
    while (owed >= dt) {
      step(dt);
      owed -= dt;
    }
  };
}
