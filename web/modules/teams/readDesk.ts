import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { fingerprint } from "@/lib/fingerprint";
import { serverClient } from "@/lib/supabase/server";
import type { Desk } from "./desk";

/** The reader's own page data, read once per request, the moment it was read, and what an open page compares to notice news. */
export const readDesk = cache(async (): Promise<Desk & { readAt: number; print: string }> => {
  const { data, error } = await (await serverClient()).rpc("my_desk");
  if (error?.code === "42501" || error?.code?.startsWith("PGRST30")) redirect("/sign-in"); // no session, or one that has ended
  if (error) throw new Error(`Could not read the team page: ${error.message}`);
  return { ...(data as unknown as Desk), readAt: Date.now(), print: fingerprint(data) };
});
