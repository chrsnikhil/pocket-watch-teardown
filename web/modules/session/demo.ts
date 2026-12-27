import "server-only";

/** Made-up people for the preview on this computer. They exist only while these settings do, which is never on Vercel. */
export function demo() {
  const password = process.env.DEMO_PASSWORD;
  const code = process.env.DEMO_CODE;
  return process.env.VERCEL || !password || !code ? null : { password, code };
}
