import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { supabaseEnv } from "./env";
import { serverFetch } from "./fetch";
import type { Database } from "./types";

export async function serverClient() {
  const { url, key } = supabaseEnv();
  const store = await cookies();
  await io(); // the client reads the clock at once, so it belongs to the request and not to the prepared page
  return createServerClient<Database>(url, key, {
    global: { fetch: serverFetch },
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          /* pages cannot write cookies; proxy.ts has already refreshed them */
        }
      },
    },
  });
}
