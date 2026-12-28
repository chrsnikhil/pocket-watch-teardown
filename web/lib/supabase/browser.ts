import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseEnv } from "./env";
import { politeFetch } from "./fetch";
import type { Database } from "./types";

let client: SupabaseClient<Database> | undefined;
export function browserClient() {
  const { url, key } = supabaseEnv();
  return (client ??= createBrowserClient<Database>(url, key, { global: { fetch: politeFetch } }));
}
/** Phones on weak networks can wait forever; a request gives up after this long. */
export const patience = () => AbortSignal.timeout(15_000);
