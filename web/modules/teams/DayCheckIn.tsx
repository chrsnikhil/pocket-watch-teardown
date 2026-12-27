"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CheckInDraft } from "@/modules/checkin/checkIn";
import { CheckInForm } from "@/modules/checkin/CheckInForm";
import type { CheckInState } from "@/modules/event/clock";
import { type Day, DAYS } from "@/modules/event/config";
import { windWatch } from "./actions";
import { accepts, asCheckIn, dayToShow, type StoredCheckIn } from "./desk";
import styles from "./TeamDesk.module.css";

/** Today's check-in. Between 9 and 10 AM two days are open at once, so the student can switch between them. */
export function DayCheckIn({
  member,
  days,
  notes,
  mine,
}: {
  member: string;
  days: CheckInState[];
  notes: string[];
  mine: StoredCheckIn[];
}) {
  const router = useRouter();
  const [picked, setPicked] = useState<Day | null>(null);
  const open = DAYS.filter((d) => accepts(days[d - 1]));
  const day = picked && open.includes(picked) ? picked : dayToShow(days, mine);
  const stored = mine.find((c) => c.day === day);
  const state = days[day - 1];

  const send = async (draft: CheckInDraft) => {
    const done = await windWatch(day, draft);
    setPicked(day);
    router.refresh();
    return done;
  };
  return (
    <div className={styles.today}>
      <header>
        <h2>Day {day}</h2>
        <p className="muted">{notes[day - 1]}</p>
        {open.length > 1 && (
          <fieldset className="choice">
            <legend>Two days are open</legend>
            {open.map((d) => (
              <label key={d}>
                <input type="radio" name="day" checked={d === day} onChange={() => setPicked(d)} />
                <span>Day {d}</span>
              </label>
            ))}
          </fieldset>
        )}
      </header>
      {stored?.excused ? (
        <p>An organiser has excused you for this day. There is nothing to do.</p>
      ) : accepts(state) ? (
        <CheckInForm
          key={day}
          day={day}
          saved={asCheckIn(stored)}
          draftKey={`web-works-${member}-${day}`}
          send={send}
        />
      ) : state === "early" ? (
        <p>
          You can check in when it opens. <Link href="/practice">Practise winding the watch</Link>.
        </p>
      ) : (
        <p>
          Check-ins are over.
          {stored ? "" : " If you missed this day for a good reason, tell an EICON organiser."}
        </p>
      )}
    </div>
  );
}
