import { EVENT, type TrackName } from "@/modules/event/config";
import { TRACK_COLOURS } from "@/modules/card/traits";

/** What the reader can do to a track's machine. */
export type Control =
  | { kind: "press"; label: string }
  | { kind: "type"; label: string; button: string; most: number }
  | { kind: "turn"; label: string; from: number; to: number; start: number; step: number };
export interface Track {
  name: TrackName;
  id: string;
  glow: string;
  line: string;
  ideas: readonly string[];
  machine: string;
  control: Control;
}

/** The words of the tracks page. The machine is described too, so the page says the same thing without its pictures. */
const DETAILS: Record<TrackName, Omit<Track, "name">> = {
  "EdTech & Smart Learning": {
    id: "edtech",
    glow: "#6cb0ff",
    line: "Help someone learn a thing faster, or remember it for longer.",
    ideas: [
      "Turn lecture notes into short daily questions",
      "Match students who can teach each other",
      "Explain one hard topic by letting people play with it",
    ],
    machine: "An orrery. Six planets keep their true speeds round the sun.",
    control: { kind: "press", label: "Turn one year" },
  },
  "HealthTech & Wellness": {
    id: "healthtech",
    glow: "#4dffe1",
    line: "Make it easier to stay well, or to find care in time.",
    ideas: [
      "Reminders that help grandparents take medicine on time",
      "Find the nearest open pharmacy or blood donor",
      "A calm place to track sleep, water and stress",
    ],
    machine: "A heart, with its electrical signal drawn round it.",
    control: { kind: "press", label: "Tap in time with your pulse" },
  },
  "FinTech & Personal Finance": {
    id: "fintech",
    glow: "#ff8fa6",
    line: "Help people see where money goes, and plan with it.",
    ideas: [
      "Split hostel and trip costs without arguments",
      "Show what a small monthly saving becomes",
      "Spot subscriptions nobody uses",
    ],
    machine: "A Galton board. One coin is luck. A hundred make a pattern you can plan with.",
    control: { kind: "press", label: "Drop 40 coins" },
  },
  "E-Commerce & Local Commerce": {
    id: "e-commerce",
    glow: "#ffa95c",
    line: "Bring the shop down the street online, and keep it fair.",
    ideas: [
      "Let a corner shop take orders in five minutes",
      "Sell used textbooks within the campus",
      "Show what is fresh at the market today",
    ],
    machine: "A shop scale. Each parcel is matched with brass weights until the beam is level.",
    control: { kind: "press", label: "Add a parcel" },
  },
  "Productivity & Developer Tools": {
    id: "productivity",
    glow: "#c39bff",
    line: "Take away a small annoyance that people meet every day.",
    ideas: [
      "Turn a messy to-do list into a plan for today",
      "Explain an error message in plain words",
      "Keep a team's links, notes and tasks in one place",
    ],
    machine: "A split-flap board, like the ones in old railway stations.",
    control: { kind: "type", label: "Your words", button: "Show it", most: 24 },
  },
  "Sustainability & Green Tech": {
    id: "sustainability",
    glow: "#a8ff78",
    line: "Waste less, and make the greener choice the easy one.",
    ideas: [
      "Share leftover canteen food before it is thrown away",
      "Compare the footprint of two ways to travel",
      "Find where to recycle a phone or a battery",
    ],
    machine:
      "A sunflower. Its seeds turn 137.5 degrees each time, the one angle that wastes no room.",
    control: {
      kind: "turn",
      label: "Angle between seeds",
      from: 134,
      to: 141,
      start: 137.5,
      step: 0.1,
    },
  },
  "Student Innovation": {
    id: "innovation",
    glow: "#f3ffd2",
    line: "Your own idea, when it fits nowhere else.",
    ideas: [
      "Something your campus needs and nobody has built",
      "A tool only your hobby would understand",
      "A small experiment that might not work",
    ],
    machine:
      "Seven double pendulums that start almost alike. A tiny difference soon leads somewhere new.",
    control: { kind: "press", label: "Lift and let go" },
  },
};
export const TRACKS: readonly Track[] = EVENT.tracks.map(({ name }) => ({
  name,
  ...DETAILS[name],
}));
export const colours = ({ name, glow }: Track) => ({ ...TRACK_COLOURS[name], glow });
export type Colours = ReturnType<typeof colours>;
