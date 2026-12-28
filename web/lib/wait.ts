/** Waits about this long. Never exactly, so that many devices that start together do not all come back together. */
export const wait = (ms: number) =>
  new Promise<void>((done) => setTimeout(done, ms * (0.75 + Math.random() / 2)));
