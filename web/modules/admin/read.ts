import "server-only";
import { redirect } from "next/navigation";
import { serverClient } from "@/lib/supabase/server";
import { EVENT } from "@/modules/event/config";
import type { JudgeDesk } from "@/modules/judging/judging";
import type { MentorDesk } from "@/modules/mentoring/help";
import type { AdminDesk } from "./attendance";
import { adminsOnly, goHome, readMe } from "./me";

/** Everything about every team. The database refuses anyone who is not an admin, and they are sent to their own page. */
export async function readAdminDesk(): Promise<AdminDesk> {
  const { data, error } = await (await serverClient()).rpc("admin_desk");
  if (error?.message.includes("not_allowed")) await goHome();
  if (error?.code === "42501") redirect("/sign-in");
  if (error) throw new Error(`Could not read the teams: ${error.message}`);
  return data as unknown as AdminDesk;
}

export async function readMentorDesk(): Promise<MentorDesk> {
  const { data, error } = await (await serverClient()).rpc("mentor_desk");
  if (error?.code === "42501") redirect("/sign-in");
  if (error?.message.includes("not_allowed")) await goHome();
  if (error) throw new Error(`Could not read the questions: ${error.message}`);
  return data as unknown as MentorDesk;
}

/** What was handed in. A judge receives their own marks, an admin everybody's. */
export async function readJudgeDesk(): Promise<JudgeDesk> {
  const { data, error } = await (await serverClient()).rpc("judge_desk");
  if (error?.message.includes("not_allowed")) await goHome();
  if (error?.code === "42501") redirect("/sign-in");
  if (error) throw new Error(`Could not read the projects to judge: ${error.message}`);
  return data as unknown as JudgeDesk;
}

export async function readEventDesk() {
  await adminsOnly();
  const client = await serverClient();
  const me = await readMe();
  const [times, news, staff, briefs, changes] = await Promise.all([
    client.from("event_settings").select("starts_at, deadline_at").single(),
    client
      .from("announcements")
      .select("id, body, created_at")
      .order("id", { ascending: false })
      .limit(50),
    client.from("staff_roles").select("email, name, role").order("email"),
    client.from("track_briefs").select("track, body"),
    client
      .from("audit_log")
      .select("id, at, actor, action, detail")
      .order("id", { ascending: false })
      .limit(60),
  ]);
  const error = times.error ?? news.error ?? staff.error ?? briefs.error ?? changes.error;
  if (error) throw new Error(`Could not read the event page: ${error.message}`);
  const inOrder = EVENT.tracks.map(({ name }) => ({
    track: name,
    body: briefs.data!.find((b) => b.track === name)?.body ?? "",
  }));
  return {
    times: times.data!,
    news: news.data!,
    staff: staff.data!.map((s) => ({ ...s, you: s.email === me.email && s.role === "admin" })),
    briefs: inOrder,
    changes: changes.data!,
  };
}
export type EventDeskData = Awaited<ReturnType<typeof readEventDesk>>;
