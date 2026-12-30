import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { serverClient } from "@/lib/supabase/server";

export type Role = "admin" | "mentor" | "judge";
export interface Me {
  email: string;
  name: string;
  roles: Role[];
}

/** Who is asking. A signed-in student, or an organiser who has been removed, is sent back to the door without a word. */
export const readMe = cache(async (): Promise<Me> => {
  const { data, error } = await (await serverClient()).rpc("who_am_i");
  if (error?.code === "42501" || error?.code?.startsWith("PGRST30")) redirect("/sign-in");
  if (error) throw new Error(`Could not read who is signed in: ${error.message}`);
  const me = data as unknown as Me;
  if (!me.roles.length) redirect("/sign-in");
  return me;
});
/** Sends everyone to the first page of their own work. */
export async function goHome(): Promise<never> {
  const { roles } = await readMe();
  redirect(roles.includes("admin") ? "/" : roles.includes("mentor") ? "/help" : "/judging");
}
/** For pages that only admins may open. The database guards the data behind them again. */
export async function adminsOnly() {
  if (!(await readMe()).roles.includes("admin")) await goHome();
}
