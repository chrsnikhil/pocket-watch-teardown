"use client";

import type { CheckIn, CheckInDraft } from "./checkIn";
import { CheckInForm } from "./CheckInForm";

/** Behaves like the real thing, including when the phone is offline, but keeps nothing. */
async function pretend(draft: CheckInDraft): Promise<CheckIn> {
  await new Promise((done) => setTimeout(done, 350));
  if (!navigator.onLine) throw new TypeError("Failed to fetch");
  return { ...draft, day: 1, late: false };
}
export function PracticeCheckIn() {
  return <CheckInForm day={1} draftKey="web-works-practice" send={pretend} />;
}
