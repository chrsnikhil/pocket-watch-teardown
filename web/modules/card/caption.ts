import { EVENT } from "@/modules/event/config";

export type CardKind = "post" | "print" | "team";

export function postCaption({
  team,
  track,
  project,
}: {
  name: string;
  team: string;
  track: string;
  project?: string;
}): string {
  const opening = project
    ? `We built ${project} at ${EVENT.name}, a three-day online hackathon by ${EVENT.host}, LICET.`
    : `I'm building at ${EVENT.name}, a three-day online hackathon by ${EVENT.host}, LICET.`;
  return `${opening}\n\nTeam: ${team}\nTrack: ${track}\n${EVENT.dates}\n\n#WebWorks #EICON #LICET #hackathon`;
}

export function cardFileName(name: string, kind: CardKind): string {
  const safe =
    name
      .normalize("NFC")
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "card";
  return `web-works-${safe}${kind === "post" ? "" : `-${kind}`}.png`;
}
