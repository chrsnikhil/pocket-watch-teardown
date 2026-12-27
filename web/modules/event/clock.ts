import { type Day, EVENT } from "./config";

const HOUR = 3_600_000;

export type CheckInState = "early" | "open" | "late" | "closed";
export interface CheckInWindow {
  opens: Date;
  closes: Date;
  lateUntil: Date;
}

export interface EventTimes {
  start: Date;
  deadline: Date;
}

/** A day opens at 9 AM, closes at midnight, and accepts late check-ins until 10 AM. Day 3 ends at the deadline. */
export function checkInWindow(day: Day, { start, deadline }: EventTimes = EVENT): CheckInWindow {
  const opens = new Date(start.getTime() + (day - 1) * 24 * HOUR);
  if (day === 3) return { opens, closes: deadline, lateUntil: deadline };
  return {
    opens,
    closes: new Date(opens.getTime() + 15 * HOUR),
    lateUntil: new Date(opens.getTime() + 25 * HOUR),
  };
}

/** For display only. The database decides with its own clock whether a check-in is accepted. */
export function checkInState(day: Day, now: Date, times?: EventTimes): CheckInState {
  const { opens, closes, lateUntil } = checkInWindow(day, times);
  if (now < opens) return "early";
  if (now < closes) return "open";
  return now < lateUntil ? "late" : "closed";
}

const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const inIndia = (at: Date) => new Date(at.getTime() + 5.5 * HOUR); // then read it with the UTC getters

/** Dates and times in India time, spelled the same by every browser and by the server. */
export const dayText = (at: Date) => {
  const d = inIndia(at);
  return `${WEEK[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};
export function timeText(at: Date): string {
  const d = inIndia(at);
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  if (!h && !m) return "midnight";
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
}
/** What a student needs to know about a day now, such as "Open until midnight". */
export function dayNote(day: Day, state: CheckInState, times?: EventTimes): string {
  const { opens, closes, lateUntil } = checkInWindow(day, times);
  switch (state) {
    case "early":
      return `Opens ${dayText(opens)}, ${timeText(opens)}`;
    case "open":
      return `Open until ${timeText(closes)}`;
    case "late":
      return `Late, open until ${timeText(lateUntil)}`;
    case "closed":
      return "Closed";
  }
}
/** "2 days 4 h 05 min", and seconds once an hour is left. */
export function timeLeft(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(s / 86400);
  const h = Math.floor(s / 3600) % 24;
  const m = Math.floor(s / 60) % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  if (days) return `${days} day${days > 1 ? "s" : ""} ${h} h ${two(m)} min`;
  return h ? `${h} h ${two(m)} min` : `${m} min ${two(s % 60)} s`;
}
