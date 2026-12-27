import "server-only";
import { serverClient } from "@/lib/supabase/server";
import type { Announcement } from "./links";

export async function readAnnouncements(): Promise<Announcement[]> {
  const { data, error } = await (
    await serverClient()
  )
    .from("announcements")
    .select("id, body, created_at")
    .order("id", { ascending: false })
    .limit(20);
  if (error) console.error("Could not read the announcements", error.message); // a team page without news beats no team page
  return data ?? [];
}
