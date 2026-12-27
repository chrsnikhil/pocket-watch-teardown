import { expect, it } from "vitest";
import { linkParts } from "./links";

it("finds web addresses and leaves the punctuation after them alone", () => {
  expect(linkParts("Join https://meet.google.com/abc-defg-hij, now.")).toEqual([
    { text: "Join " },
    { text: "meet.google.com/abc-defg-hij", href: "https://meet.google.com/abc-defg-hij" },
    { text: ", now." },
  ]);
  expect(linkParts("No links, javascript:alert(1)")).toEqual([
    { text: "No links, javascript:alert(1)" },
  ]);
});
