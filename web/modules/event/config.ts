/** Every public fact about the event. Times are fixed to India time, whatever the reader's device says. */
export const IST = "+05:30";
const ist = (local: string) => new Date(`${local}${IST}`);

export type Day = 1 | 2 | 3;
export const DAYS: readonly Day[] = [1, 2, 3];

export const EVENT = {
  name: "Web Works",
  host: "EICON",
  hostLong: "Engineers Integrated for Computing Needs",
  department: "Department of CSE, LICET Chennai",
  start: ist("2026-12-29T09:00:00"),
  deadline: ist("2026-12-31T18:00:00"),
  dates: "29–31 December 2026",
  registerUrl: "https://forms.gle/NnbXhqFtgcSLcfjJ6",
  contact: {
    email: "eiconcse@licet.ac.in",
    instagram: "cse_eicon",
    college: "https://licet.ac.in",
  },
  team: { min: 2, max: 4 },
  /** slot: the watch part that stands for the track on the home page. */
  tracks: [
    { name: "EdTech & Smart Learning", slot: "barrel" },
    { name: "HealthTech & Wellness", slot: "balance" },
    { name: "FinTech & Personal Finance", slot: "center" },
    { name: "E-Commerce & Local Commerce", slot: "third" },
    { name: "Productivity & Developer Tools", slot: "escape" },
    { name: "Sustainability & Green Tech", slot: "mainspring" },
    { name: "Student Innovation", slot: "crownWheel" },
  ],
  prizes: [
    { place: "First", rupees: 2500 },
    { place: "Second", rupees: 1500 },
    { place: "Third", rupees: 1000 },
  ],
  /** The table `scores` has a column for each key, with the same highest marks. */
  scoring: [
    { key: "product", name: "Working product", points: 30 },
    { key: "idea", name: "Idea and usefulness", points: 25 },
    { key: "code", name: "Code and steady progress", points: 20 },
    { key: "design", name: "Design", points: 15 },
    { key: "presentation", name: "Presentation", points: 10 },
  ],
} as const;

export type TrackName = (typeof EVENT.tracks)[number]["name"];
