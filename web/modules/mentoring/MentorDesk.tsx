"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import admins from "@/modules/admin/Admin.module.css";
import { useLive } from "@/modules/ui/useLive";
import { useTimeOf } from "@/modules/ui/useTimeOf";
import { loadMentorDesk, TALK_TABLES } from "./actions";
import { chime } from "./chime";
import { ChimeSwitch } from "./ChimeSwitch";
import {
  awaitsMentor,
  isHelping,
  isWaiting,
  type MentorDesk as Desk,
  news,
  type Question,
  waited,
} from "./help";
import styles from "./MentorDesk.module.css";
import { QuestionCard } from "./QuestionCard";
import { TeamsToMentor } from "./TeamsToMentor";
import { WaitingDial } from "./WaitingDial";

const TABLES = [...TALK_TABLES, "team_mentors", "teams", "check_ins", "projects"];
const VIEWS = {
  waiting: {
    label: "Waiting",
    has: isWaiting,
    none: "Nobody is waiting. A new question appears here by itself.",
  },
  others: {
    label: "With others",
    has: (q) => q.status === "claimed" && !q.mine,
    none: "No other mentor is helping a team right now.",
  },
  finished: {
    label: "Finished",
    has: (q) => q.status === "closed",
    none: "Nothing was finished in the last day.",
  },
} as const satisfies Record<string, { label: string; has: (q: Question) => boolean; none: string }>;
type View = keyof typeof VIEWS;

/** Everything a mentor does: see who waits and for how long, take a question, write with the team, and look after teams. */
export function MentorDesk({ first, me, admin }: { first: Desk; me: string; admin: boolean }) {
  const [desk, setDesk] = useState(first);
  const [view, setView] = useState<View>("waiting");
  const latest = useRef(first);
  const reload = useCallback(async () => {
    const next = await loadMentorDesk();
    const { asked, replied } = news(latest.current, next);
    latest.current = next;
    setDesk(next);
    chime.tell({ waiting: asked ? next.questions.filter(isWaiting).length : 0, replied });
  }, []);
  const live = useLive(reload, TABLES, { always: true }); // the chime has to work from another tab
  const now = useTimeOf(desk.now);

  const { questions, teams, briefs } = desk;
  const byId = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const teamOf = (q: Question) => byId.get(q.team)!;
  const waiting = questions.filter(isWaiting);
  const helping = questions.filter(isHelping);
  const shown = questions.filter(VIEWS[view].has);
  if (view === "finished") shown.sort((a, b) => b.closedAt!.localeCompare(a.closedAt!));
  useTitleCount(waiting.length + helping.filter(awaitsMentor).length);

  const list = (some: Question[]) => (
    <ul className={styles.questions}>
      {some.map((q) => (
        <QuestionCard
          key={q.id}
          question={q}
          team={teamOf(q)}
          brief={briefs[teamOf(q).track]}
          now={now}
          admin={admin}
          reload={reload}
        />
      ))}
    </ul>
  );
  return (
    <div className={`${admins.page} ${styles.page}`}>
      <header className={styles.top}>
        <h1>Help</h1>
        <p>
          {waiting.length ? (
            <>
              <strong>
                {waiting.length === 1
                  ? "1 question is waiting for a mentor."
                  : `${waiting.length} questions are waiting for a mentor.`}
              </strong>{" "}
              {waiting.length > 1 && `The longest has waited ${waited(waiting[0].since, now)}. `}
            </>
          ) : (
            "Nobody is waiting for a mentor. "
          )}
          <br />
          <span className="muted">{live ? "Updates by itself." : "Checked every minute."}</span>
        </p>
      </header>
      {helping.length > 0 && (
        <section className={styles.helping} aria-labelledby="helping-title">
          <h2 id="helping-title">You are helping</h2>
          {list(helping)}
        </section>
      )}
      <aside className={styles.side} aria-label="Waiting times">
        <WaitingDial questions={waiting} teamOf={teamOf} now={now} />
        <ChimeSwitch />
        <details className={styles.more} open={!questions.some((q) => q.mine)}>
          <summary>How this page works</summary>
          <ol>
            <li>Take a question. The other mentors then see that it is yours.</li>
            <li>
              Write to the team here, or call them. You see their phone number while you are helping
              them.
            </li>
            <li>
              Finish it when they can go on. If they are still stuck, they ask again and it comes
              back.
            </li>
          </ol>
        </details>
      </aside>
      <div className={styles.rest}>
        <section className={styles.part} aria-labelledby="questions-title">
          <h2 id="questions-title">Questions</h2>
          <fieldset className="choice">
            <legend className="sr-only">Which questions</legend>
            {(Object.keys(VIEWS) as View[]).map((v) => (
              <label key={v}>
                <input type="radio" name="view" checked={v === view} onChange={() => setView(v)} />
                <span>
                  {VIEWS[v].label} {questions.filter(VIEWS[v].has).length}
                </span>
              </label>
            ))}
          </fieldset>
          {shown.length ? list(shown) : <p className="muted">{VIEWS[view].none}</p>}
        </section>
        <TeamsToMentor teams={teams} me={me} admin={admin} reload={reload} />
      </div>
    </div>
  );
}

/** Puts the number of questions that need an answer in the name of the tab, where it can be seen from another one. */
function useTitleCount(count: number) {
  useEffect(() => {
    const plain = document.title;
    if (count) document.title = `(${count}) ${plain}`;
    return () => {
      document.title = plain;
    };
  }, [count]);
}
