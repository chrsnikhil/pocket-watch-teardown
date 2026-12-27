import type { Tables } from "@/lib/supabase/types";

export type Change = Pick<Tables<"audit_log">, "id" | "at" | "actor" | "action" | "detail">;

const VERBS: Record<string, string> = { insert: "Added", update: "Changed", delete: "Removed" };
const THINGS: Record<string, string> = {
  teams: "team",
  team_members: "student",
  staff_roles: "organiser",
  event_settings: "event times",
  announcements: "announcement",
  track_briefs: "the problem for",
};
type Row = Record<string, unknown> | undefined;

/** One line of the record in words, such as "Changed student Asha: email". */
export function changeText({ action, detail }: Pick<Change, "action" | "detail">): string {
  if (action === "excuse_check_in")
    return `Excused a student for Day ${(detail as { day: number }).day}: ${(detail as { reason: string }).reason}`;
  const about = String((detail as { name?: unknown } | null)?.name ?? "");
  if (action === "make_code") return "Made a sign-in code for a student";
  if (action === "reset_sign_in") return `Freed the place of ${about}, who chooses a new password`;
  if (action === "new_team_code") return `Made a new team code for ${about}`;
  if (action === "save_project")
    return `Changed the project of ${about}: ${Object.keys((detail as { changed: object }).changed)
      .join(", ")
      .replaceAll("_", " ")}`;
  if (action === "submit_project") return `Handed in the project of ${about}`;
  const [verb, table] = action.split(" ");
  const { before, after } = detail as { before?: Row; after?: Row };
  const row = after ?? before ?? {};
  const name =
    [row.track && !row.name ? row.track : row.name || null, row.email, row.body].find(
      (v): v is string => typeof v === "string",
    ) ?? "";
  const changed =
    before && after
      ? Object.keys({ ...before, ...after }).filter(
          (k) =>
            JSON.stringify(before[k]) !== JSON.stringify(after[k]) &&
            (k === "deadline_at" || !/_id$|_at$/.test(k)),
        )
      : [];
  return `${VERBS[verb] ?? verb} ${THINGS[table] ?? table}${name && ` ${name.length > 60 ? `${name.slice(0, 57)}...` : name}`}${changed.length ? `: ${changed.join(", ").replaceAll("_", " ")}` : ""}`;
}
