import { describe, expect, it } from "vitest";
import { cardPeople, dayToShow, type DeskMember, markOf } from "./desk";

const wound = (day: 1 | 2 | 3, more = {}) => ({
  day,
  work: "code" as const,
  line: "x",
  mood: "on_track" as const,
  late: false,
  excused: false,
  ...more,
});

describe("which day to show", () => {
  it("prefers the day that closes first and still needs winding", () => {
    expect(dayToShow(["late", "open", "early"], [])).toBe(1);
    expect(dayToShow(["late", "open", "early"], [wound(1)])).toBe(2);
  });
  it("stays on today once wound, and looks ahead or back outside the event", () => {
    expect(dayToShow(["closed", "open", "early"], [wound(2)])).toBe(2);
    expect(dayToShow(["early", "early", "early"], [])).toBe(1);
    expect(dayToShow(["closed", "early", "early"], [])).toBe(2);
    expect(dayToShow(["closed", "closed", "closed"], [])).toBe(3);
  });
});

it("marks every day in words", () => {
  expect(markOf([wound(1)], 1, "closed")).toBe("wound");
  expect(markOf([wound(1, { late: true })], 1, "late")).toBe("late");
  expect(markOf([wound(1, { late: true, excused: true })], 1, "closed")).toBe("excused");
  expect([
    markOf([], 1, "closed"),
    markOf([], 1, "open"),
    markOf([], 1, "late"),
    markOf([], 1, "early"),
  ]).toEqual(["missed", "waiting", "waiting", "upcoming"]);
});

it("turns a team into cards, counting excused days", () => {
  const member = (name: string, days: 0 | 1): DeskMember => ({
    id: name,
    name,
    section: "1st Year CSE-A",
    look: {},
    joined: true,
    me: false,
    checkIns: days ? [wound(1, { excused: true })] : [],
  });
  const [a, b] = cardPeople({
    number: 4,
    name: "Null Pointers",
    track: "Student Innovation",
    members: [member("Asha", 1), member("Kabir", 0)],
  });
  expect(a).toMatchObject({
    name: "Asha",
    index: 0,
    of: 2,
    days: 1,
    mates: ["Kabir"],
    year: "1st Year CSE-A",
  });
  expect(b).toMatchObject({ index: 1, days: 0, mates: ["Asha"] });
});
