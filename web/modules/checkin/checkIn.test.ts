import { describe, expect, it } from "vitest";
import { CheckInRefused, lineProblem, refusalFrom } from "./checkIn";

describe("check-in", () => {
  it("wants one real line, up to 120 characters", () => {
    expect(lineProblem("  ")).toMatch(/Write one line/);
    expect(lineProblem("x".repeat(121))).toMatch(/Shorten/);
    expect(lineProblem(` ${"x".repeat(120)} `)).toBeNull();
  });
  it("explains a refusal, and leaves other failures alone", () => {
    expect(refusalFrom("closed")).toBeInstanceOf(CheckInRefused);
    expect(refusalFrom("closed")!.message).toMatch(/organiser/);
    expect(refusalFrom("Failed to fetch")).toBeNull();
  });
});
