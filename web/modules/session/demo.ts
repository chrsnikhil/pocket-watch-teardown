import "server-only";
import { supabaseEnv } from "@/lib/supabase/env";

/** Made-up people for "pnpm preview". They exist only in the database on this computer, never in the one the sites use online. */
export function demo() {
  const password = process.env.DEMO_PASSWORD;
  const code = process.env.DEMO_CODE;
  const local = new URL(supabaseEnv().url).hostname === "127.0.0.1";
  return local && password && code ? { password, code } : null;
}
