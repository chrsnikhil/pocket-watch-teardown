import type { TrackName } from "@/modules/event/config";
import type { Look } from "./traits";

/** Everything a card shows. There is deliberately no place for an email address or a phone number. */
export interface CardPerson {
  name: string;
  team: string;
  track: TrackName;
  year: string;
  /** The team ID, engraved where a watch carries its number. */
  teamNumber: number;
  /** Place in the team, from 0, and team size: these decide which edges carry a linking wheel. */
  index: number;
  of: number;
  mates: string[];
  /** Days checked in, 0 to 3. */
  days: number;
  project?: string;
  look?: Partial<Look>;
  /** Direction the eyes look, in radians. Straight ahead when absent. */
  gaze?: number;
}
