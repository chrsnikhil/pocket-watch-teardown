import { describe, expect, it } from "vitest";
import { checkInState, checkInWindow, dayNote } from "./clock";
import { EVENT } from "./config";

const at = (local: string) => new Date(`${local}+05:30`);

describe("check-in windows, in India time", () => {
  it.each([
    [1, "2026-12-29T08:59:59", "early"],
    [1, "2026-12-29T09:00:00", "open"],
    [1, "2026-12-29T23:59:59", "open"],
    [1, "2026-12-30T00:00:00", "late"],
    [1, "2026-12-30T09:59:59", "late"],
    [1, "2026-12-30T10:00:00", "closed"],
    [2, "2026-12-30T09:30:00", "open"],
    [3, "2026-12-31T17:59:59", "open"],
    [3, "2026-12-31T18:00:00", "closed"],
  ] as const)("day %i at %s is %s", (day, time, state) => {
    expect(checkInState(day, at(time))).toBe(state);
  });

  it("does not depend on the device's time zone", () => {
    expect(checkInWindow(1).opens.toISOString()).toBe("2026-12-29T03:30:00.000Z");
  });
});

describe("event facts", () => {
  it("scoring adds up to 100", () => {
    expect(EVENT.scoring.reduce((sum, s) => sum + s.points, 0)).toBe(100);
  });
  it("has seven tracks and the registration form", () => {
    expect(EVENT.tracks).toHaveLength(7);
    expect(EVENT.registerUrl).toBe("https://forms.gle/NnbXhqFtgcSLcfjJ6");
  });
  it("prizes add up to the promised pool", () => {
    expect(EVENT.prizes.reduce((sum, p) => sum + p.rupees, 0)).toBe(5000);
  });
});

describe("in words", () => {
  it("tells the student when a day opens and closes, in India time", () => {
    expect([
      dayNote(1, "early"),
      dayNote(1, "open"),
      dayNote(1, "late"),
      dayNote(1, "closed"),
      dayNote(3, "open"),
    ]).toEqual([
      "Opens Tue 29 Dec, 9 AM",
      "Open until midnight",
      "Late, open until 10 AM",
      "Closed",
      "Open until 6 PM",
    ]);
  });
  it("follows the times an admin has set", () => {
    const moved = {
      start: new Date("2027-01-05T10:30:00+05:30"),
      deadline: new Date("2027-01-07T12:00:00+05:30"),
    };
    expect([
      dayNote(2, "early", moved),
      dayNote(1, "open", moved),
      dayNote(3, "open", moved),
    ]).toEqual(["Opens Wed 6 Jan, 10:30 AM", "Open until 1:30 AM", "Open until 12 PM"]);
    expect(checkInState(1, new Date("2027-01-05T10:29:00+05:30"), moved)).toBe("early");
  });
});
