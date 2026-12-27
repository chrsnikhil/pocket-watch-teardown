import type { PostgrestError } from "@supabase/supabase-js";
import { Refused } from "@/lib/refused";
import { browserClient, patience } from "@/lib/supabase/browser";
import type { Day, TrackName } from "@/modules/event/config";
import { type FormTeam, normalizeEmail } from "@/modules/teams/form";
import type { AdminDesk } from "./attendance";

/** The database checks that the reader is an admin. These functions only carry requests and put refusals in words. */
const REFUSALS: Record<string, string> = {
  "23505": "That is already in use by another team or student.",
  "23514": "Check what you typed. Something is empty or not in the right form.",
  PGRST116: "Nothing was changed. It may have been removed already, or you may not change it.",
  "42501": "Only organisers can do this. Reload the page to sign in again.",
};
function result<T>({ data, error }: { data: T; error: PostgrestError | null }): NonNullable<T> {
  if (!error) return data as NonNullable<T>;
  if (error.message.includes("not_allowed")) throw new Refused(REFUSALS["42501"]);
  if (error.message.includes("bad_input")) throw new Refused(REFUSALS["23514"]);
  throw error.code in REFUSALS ? new Refused(REFUSALS[error.code]) : new Error(error.message);
}

/** A change in any of these is a reason to call loadDesk again. */
export const TEAM_TABLES = ["check_ins", "team_members", "teams", "projects", "submissions"];
export const loadDesk = async () =>
  result(await browserClient().rpc("admin_desk").abortSignal(patience())) as unknown as AdminDesk;

export interface MemberDraft {
  name: string;
  email: string;
  section: string;
}
const tidy = ({ name, email, section }: MemberDraft) => ({
  name: name.trim(),
  email: normalizeEmail(email),
  section: section.trim(),
});
// `.select().single()` makes a change that touched nothing an error, not a silent success
export const correctMember = async (id: string, draft: MemberDraft) =>
  result(
    await browserClient()
      .from("team_members")
      .update(tidy(draft))
      .eq("id", id)
      .select("id")
      .abortSignal(patience())
      .single(),
  );
export const addMember = async (team: string, position: number, draft: MemberDraft) =>
  result(
    await browserClient()
      .from("team_members")
      .insert({ team_id: team, position, ...tidy(draft) })
      .select("id")
      .abortSignal(patience())
      .single(),
  );
/** The team's files go first, because once the team is gone nothing points to them any more. */
export async function removeTeam(id: string) {
  const files = browserClient().storage.from("projects");
  for (const folder of [`${id}/slides`, `${id}/zip`]) {
    const { data } = await files.list(folder);
    if (data?.length) await files.remove(data.map((f) => `${folder}/${f.name}`));
  }
  result(
    await browserClient()
      .from("teams")
      .delete()
      .eq("id", id)
      .select("id")
      .abortSignal(patience())
      .single(),
  );
}
export const resetSignIn = async (member: string) => {
  result(
    await browserClient()
      .rpc("reset_sign_in", { p_member: member })
      .abortSignal(patience())
      .then(({ error }) => ({ data: true, error })),
  );
};
export const newTeamCode = async (team: string) =>
  result(await browserClient().rpc("new_team_code", { p_team: team }).abortSignal(patience()));
export const codeSent = async (team: string) =>
  result(
    await browserClient()
      .from("team_contacts")
      .update({ code_sent_at: new Date().toISOString() })
      .eq("team_id", team)
      .select("team_id")
      .abortSignal(patience())
      .single(),
  );
export interface TeamDraft {
  name: string;
  track: TrackName;
  phone: string;
}
export async function correctTeam(id: string, { name, track, phone }: TeamDraft) {
  result(
    await browserClient()
      .from("teams")
      .update({ name: name.trim(), track })
      .eq("id", id)
      .select("id")
      .abortSignal(patience())
      .single(),
  );
  result(
    await browserClient()
      .from("team_contacts")
      .update({ phone: phone.trim() })
      .eq("team_id", id)
      .select("team_id")
      .abortSignal(patience())
      .single(),
  );
}
/** More time for one team. Without a time, the team goes back to the common deadline. */
export async function giveTime(id: string, until: string | null, reason: string) {
  if (until && reason.trim().length < 3)
    throw new Refused("Write the reason first. It is kept in the record.");
  result(
    await browserClient()
      .from("teams")
      .update({ deadline_at: until, deadline_reason: until ? reason.trim() : "" })
      .eq("id", id)
      .select("id")
      .abortSignal(patience())
      .single(),
  );
}
export async function excuse(member: string, day: Day, reason: string) {
  if (reason.trim().length < 3)
    throw new Refused("Write the reason first. It is kept in the record.");
  result(
    await browserClient()
      .rpc("excuse_check_in", { p_member: member, p_day: day, p_reason: reason })
      .abortSignal(patience()),
  );
}

export interface ImportResult {
  added: number;
  unchanged: number;
  problems: { team: string; message: string }[];
}
export const importTeams = async (teams: FormTeam[]) =>
  result(
    await browserClient()
      .rpc("import_teams", {
        p_rows: teams.map((t) => ({ ...t, members: t.members.map((m) => ({ ...m })) })),
      })
      .abortSignal(AbortSignal.timeout(60_000)),
  ) as unknown as ImportResult;

export const saveTimes = async (starts_at: string, deadline_at: string) =>
  result(
    await browserClient()
      .from("event_settings")
      .update({ starts_at, deadline_at })
      .eq("only_row", true)
      .select("only_row")
      .abortSignal(patience())
      .single(),
  );
export const announce = async (body: string) =>
  result(
    await browserClient()
      .from("announcements")
      .insert({ body: body.trim() })
      .select("id")
      .abortSignal(patience())
      .single(),
  );
export const withdraw = async (id: number) =>
  result(
    await browserClient()
      .from("announcements")
      .delete()
      .eq("id", id)
      .select("id")
      .abortSignal(patience())
      .single(),
  );
export const saveBrief = async (track: string, body: string) =>
  result(
    await browserClient()
      .from("track_briefs")
      .update({ body: body.trim() })
      .eq("track", track)
      .select("track")
      .abortSignal(patience())
      .single(),
  );
/** Returns the invitation code, which is not kept anywhere it could be read again. */
export const inviteOrganiser = async (email: string, name: string, role: string) =>
  result(
    await browserClient()
      .rpc("invite_organiser", {
        p_email: normalizeEmail(email),
        p_name: name.trim(),
        p_role: role,
      })
      .abortSignal(patience()),
  );
export const removeOrganiser = async (email: string, role: string) =>
  result(
    await browserClient()
      .from("staff_roles")
      .delete()
      .eq("email", email)
      .eq("role", role)
      .select("email")
      .abortSignal(patience())
      .single(),
  );
