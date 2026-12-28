import { expect, test } from "vitest";
import { fingerprint } from "./fingerprint";

test("the same page has the same fingerprint, and any change gives another", () => {
  const desk = {
    team: { name: "Null Pointers", help: [{ body: "கவிதா is stuck" }] },
    days: ["open"],
  };
  expect(fingerprint(desk)).toBe(fingerprint(structuredClone(desk)));
  expect(fingerprint(desk)).not.toBe(fingerprint({ ...desk, days: ["late"] }));
  expect(new Set(Array.from({ length: 5000 }, (_, n) => fingerprint({ n }))).size).toBe(5000);
});
