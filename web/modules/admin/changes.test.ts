import { expect, it } from "vitest";
import { changeText } from "./changes";

it("puts the record in words", () => {
  expect(
    changeText({
      action: "update team_members",
      detail: {
        before: { name: "Asha", email: "a@x.y", user_id: "1" },
        after: { name: "Asha", email: "b@x.y" },
      },
    }),
  ).toBe("Changed student Asha: email");
  expect(
    changeText({ action: "insert announcements", detail: { after: { body: "x".repeat(80) } } }),
  ).toBe(`Added announcement ${"x".repeat(57)}...`);
  expect(
    changeText({
      action: "delete staff_roles",
      detail: { before: { email: "m@x.y", role: "mentor" } },
    }),
  ).toBe("Removed organiser m@x.y");
  expect(
    changeText({
      action: "update event_settings",
      detail: { before: { starts_at: "1" }, after: { starts_at: "2" } },
    }),
  ).toBe("Changed event times");
  expect(changeText({ action: "excuse_check_in", detail: { day: 2, reason: "Fever" } })).toBe(
    "Excused a student for Day 2: Fever",
  );
});
