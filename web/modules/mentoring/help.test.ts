import { describe, expect, it } from "vitest";
import { arcPath, JEWEL, placeJewels, pointAt, shareOf } from "./dial";
import { awaitsMentor, type MentorDesk, news, type Question, saidAt, waited } from "./help";

const NOW = Date.parse("2026-12-30T10:00:00+05:30");
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const message = (mentor: boolean, id = 1) => ({ id, mentor, by: "", body: "", at: ago(1) });
const question = (over: Partial<Question> = {}): Question => ({
  id: "a",
  team: "t",
  status: "open",
  body: "Our page is blank",
  by: "Asha",
  askedAt: ago(12),
  since: ago(12),
  closedAt: null,
  closedBy: null,
  mentor: null,
  mine: false,
  messages: [],
  ...over,
});
const desk = (...questions: Question[]): MentorDesk => ({
  now: ago(0),
  startsAt: ago(1500),
  briefs: {},
  teams: [],
  questions,
});

describe("words about time", () => {
  it("says how long a team has waited", () => {
    expect([0, 0.9, 12, 71, 60 * 27].map((m) => waited(ago(m), NOW))).toEqual([
      "just now",
      "just now",
      "12 min",
      "1 h 11 min",
      "1 d 3 h",
    ]);
    expect(waited(ago(-3), NOW)).toBe("just now"); // two clocks never agree exactly
  });
  it("leaves the day out only for today in India", () => {
    expect(saidAt("2026-12-30T09:12:00+05:30", NOW)).toBe("9:12 AM");
    expect(saidAt("2026-12-29T23:50:00+05:30", NOW)).toBe("Tue 29 Dec, 11:50 PM");
  });
});

describe("what a mentor hears about", () => {
  const helping = (...messages: Question["messages"]) =>
    question({ status: "claimed", mine: true, messages });
  it("is a new question, and one that was asked again", () => {
    const old = desk(question());
    expect(news(old, desk(question()))).toEqual({ asked: false, replied: false });
    expect(news(old, desk(question(), question({ id: "b" }))).asked).toBe(true);
    expect(news(old, desk(question({ since: ago(0) }))).asked).toBe(true);
    expect(news(desk(question({ status: "closed" })), old).asked).toBe(true);
  });
  it("is an answer from the team they are helping, and not their own words", () => {
    const before = desk(helping(message(true)));
    expect(news(before, desk(helping(message(true), message(false, 2)))).replied).toBe(true);
    expect(news(before, desk(helping(message(true), message(true, 2)))).replied).toBe(false);
    const others = question({ status: "claimed", messages: [message(false)] });
    expect(news(desk(question()), desk(others)).replied).toBe(false);
  });
  it("does not include a conversation they have just taken over", () => {
    expect(news(desk(), desk(helping(message(false)))).replied).toBe(false);
  });
  it("knows whose turn it is", () => {
    expect(awaitsMentor(question())).toBe(false);
    expect(awaitsMentor(helping(message(true), message(false, 2)))).toBe(true);
    expect(awaitsMentor(helping(message(false), message(true, 2)))).toBe(false);
  });
});

describe("the waiting dial", () => {
  it("runs clockwise from the lower left to the lower right, with half an hour at the top", () => {
    const [start, half, end] = [0, 0.5, 1].map((s) => pointAt(s));
    expect(half).toEqual({ x: 160, y: 26 });
    expect(start.x).toBeLessThan(160);
    expect(start.y).toBeGreaterThan(160);
    expect(end).toEqual({ x: 320 - start.x, y: start.y });
    expect(shareOf(600)).toBe(1);
    expect(arcPath(0, 1)).toContain("0 1 1"); // the long way round
    expect(arcPath(0, 0.5)).toContain("0 0 1");
  });
  it("never lays one jewel over another while there is room", () => {
    const waits = [300, 90, 62, 27, 26, 25, 4, 3, 0];
    const jewels = placeJewels(waits);
    for (const [i, a] of jewels.entries())
      for (const b of jewels.slice(i + 1))
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(2 * JEWEL);
    expect(jewels.every(({ x, y }) => x > 0 && x < 320 && y > 0 && y < 320)).toBe(true);
  });
  it("still shows every team when there is no room", () => {
    expect(placeJewels(Array(12).fill(5))).toHaveLength(12);
  });
});
