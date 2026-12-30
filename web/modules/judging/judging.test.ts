import { expect, it } from "vitest";
import { EVENT } from "@/modules/event/config";
import { type JudgedTeam, type Marks, readMarks, resultRows, results, total } from "./judging";

const marks = (product: number): Marks => ({
  product,
  idea: 20,
  code: 10,
  design: 10,
  presentation: 5,
});
const team = (number: number, ...given: [string, number][]): JudgedTeam => ({
  id: String(number),
  number,
  name: `Team ${number}`,
  track: "Student Innovation",
  closesAt: "",
  brief: null,
  members: ["Asha", "Kabir"],
  submission: { version: 1, by: "Asha", at: "", project: { name: "P" } as never },
  checkIns: [],
  scores: given.map(([judge, product]) => ({
    judge,
    mine: false,
    version: 1,
    at: "",
    note: "Good",
    marks: marks(product),
  })),
});

it("ranks by the average of the judges' totals, and lets equal teams share a place", () => {
  const ranked = results([
    team(1),
    team(2, ["a", 10], ["b", 20]),
    team(3, ["a", 30]),
    team(4, ["a", 15], ["b", 15]),
    team(5, ["a", 1]),
  ]);
  expect(ranked.map((r) => [r.team.number, r.place, r.average])).toEqual([
    [3, 1, 75],
    [2, 2, 60],
    [4, 2, 60],
    [5, 4, 46],
    [1, null, null],
  ]);
});

it("takes whole marks within each limit, and only all five together", () => {
  const typed = { product: "30", idea: "25", code: "20", design: "15", presentation: " 10 " };
  expect(total(readMarks(typed)!)).toBe(100);
  expect(readMarks({ ...typed, product: "0" })?.product).toBe(0);
  for (const wrong of ["", "31", "-1", "7.5", "1e1", "ten"])
    expect(readMarks({ ...typed, product: wrong }), wrong).toBeNull();
});

it("writes one line a team, with every judge in columns of their own", () => {
  const judges = [
    { id: "a", name: "Anu" },
    { id: "b", name: "Bala" },
  ];
  const [head, first] = resultRows({ judges, teams: [team(3, ["b", 30])] });
  expect(first).toHaveLength(head.length);
  expect(head).toHaveLength(8 + 2 * (EVENT.scoring.length + 2));
  expect(first[head.indexOf("Anu: total")]).toBe("");
  expect(first[head.indexOf("Bala: total")]).toBe("75");
  expect(first[head.indexOf("Bala: note")]).toBe("Good");
  expect(first.slice(0, 4)).toEqual(["1", "75", "1 of 2", "WW-03"]);
});
