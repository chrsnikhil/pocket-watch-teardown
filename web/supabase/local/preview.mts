import { type ChildProcess, spawn } from "node:child_process";
import { openDatabase } from "./database";
import { DEMO, fill } from "./people";
import { serveDatabase } from "./server";

/**
 * "pnpm preview": both sites with made-up people, on this computer only. "pnpm preview --as-built" starts the sites as they
 * were last built, and "pnpm preview --database" starts the database alone.
 */
const DATABASE = 3309;
const SITES = {
  public: { SITE: "", address: "http://127.0.0.1:3310" },
  desk: { SITE: "desk", address: "http://localhost:3311" },
};
const settings = {
  ...process.env,
  ...DEMO,
  PREVIEW: "1",
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${DATABASE}`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "made-up",
  NEXT_PUBLIC_SITE_URL: SITES.public.address,
};

const running = new Set<ChildProcess>();
const next = (site: string, ...words: string[]) => {
  const child = spawn("next", words, {
    env: { ...settings, SITE: site },
    stdio: ["ignore", "pipe", "inherit"],
  });
  running.add(child);
  child.on("exit", () => running.delete(child));
  return child;
};
const stop = (code = 0): never => {
  for (const child of running) child.kill();
  process.exit(code);
};
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());

/** What a build has to say matters only when it fails. */
async function build(site: string) {
  const child = next(site, "build");
  let said = "";
  child.stdout.on("data", (words) => (said += words));
  if (await new Promise((done) => child.on("exit", done))) {
    console.error(said);
    stop(1);
  }
}

const db = await openDatabase();
await fill(db);
await serveDatabase(db, DATABASE);
console.log("The made-up database is ready.");

if (!process.argv.includes("--database"))
  // one after the other, because both builds write next-env.d.ts
  for (const { SITE, address } of Object.values(SITES)) {
    if (!process.argv.includes("--as-built")) await build(SITE);
    const { hostname, port } = new URL(address);
    next(SITE, "start", "--hostname", hostname, "--port", port).stdout.resume();
    console.log(`${SITE ? "Organisers' site" : "Public site"}: ${address}`);
  }
