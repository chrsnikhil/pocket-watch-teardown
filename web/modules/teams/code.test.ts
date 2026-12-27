import { expect, it } from "vitest";
import { codeFrom, invitation, isCode, joinLink, showCode, teamId } from "./code";

it("finds the code in anything a student might type or paste", () => {
  for (const typed of [
    "K7QM4TXP",
    " k7qm-4txp ",
    "K7QM 4TXP",
    "https://web-works.example/sign-in#K7QM4TXP",
    "k7qm4txp.",
  ])
    expect(codeFrom(typed), typed).toBe("K7QM4TXP");
  expect([isCode(codeFrom("K7QM-4TX")), isCode(codeFrom(""))]).toEqual([false, false]);
  expect(showCode("K7QM4TXP")).toBe("K7QM-4TXP");
});
it("numbers teams the same way everywhere", () =>
  expect([1, 42, 107].map(teamId)).toEqual(["WW-01", "WW-42", "WW-107"]));
it("sends a link that opens on the team, and says to keep it inside the team", () => {
  const text = invitation(
    { name: "Null Pointers", number: 4, code: "K7QM4TXP" },
    "Web Works",
    "https://site.example",
  );
  expect(text).toContain("https://site.example/sign-in#K7QM4TXP");
  expect(text).toContain("WW-04");
  expect(text).toContain("only with your team");
  expect(codeFrom(joinLink("https://site.example", "K7QM4TXP"))).toBe("K7QM4TXP");
});
