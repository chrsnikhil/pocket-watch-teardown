"use client";

import { teamId } from "@/modules/teams/code";
import { useTask } from "@/modules/ui/useTask";
import { lookAfter } from "./actions";
import type { MentoredTeam } from "./help";
import styles from "./MentorDesk.module.css";
import { Links, Reach } from "./QuestionCard";

/** Teams that ticked "mentor" when they registered. One mentor looks after each, so that nobody is forgotten or asked twice. */
export function TeamsToMentor({
  teams,
  me,
  admin,
  reload,
}: {
  teams: MentoredTeam[];
  me: string;
  admin: boolean;
  reload: () => Promise<void>;
}) {
  const rank = (t: MentoredTeam) => (t.mine ? 0 : t.mentor ? 2 : 1);
  const shown = teams.filter((t) => t.asked || t.mentor).sort((a, b) => rank(a) - rank(b));
  const free = shown.filter((t) => !t.mentor).length;
  return (
    <section className={styles.part} aria-labelledby="teams-title">
      <h2 id="teams-title">Teams that asked for a mentor</h2>
      <p>
        {!shown.length
          ? "No team has asked for one yet."
          : free
            ? `${free} of ${shown.length} ${free === 1 ? "has" : "have"} no mentor yet. Look after one, and you can call them at any time.`
            : "Every one of them has a mentor."}
      </p>
      <ul className={styles.teams}>
        {shown.map((t) => (
          <Team key={t.id} team={t} me={me} admin={admin} reload={reload} />
        ))}
      </ul>
    </section>
  );
}

function Team({
  team: t,
  me,
  admin,
  reload,
}: {
  team: MentoredTeam;
  me: string;
  admin: boolean;
  reload: () => Promise<void>;
}) {
  const { busy, problem, run } = useTask();
  const change = (on: boolean) =>
    run(async () => {
      try {
        await lookAfter(t.id, on);
      } finally {
        await reload();
      }
    });
  const latest = t.lines.at(0);
  return (
    <li data-mine={t.mine}>
      <div>
        <h3>
          {t.name} <span className={styles.id}>{teamId(t.number)}</span>
        </h3>
        <p className="muted">
          {t.track}
          {t.project && `, building ${t.project}`}
        </p>
        <p className="muted">{t.members.join(", ")}</p>
        {latest && (
          <p>
            Day {latest.day}, {latest.by}: {latest.line}
          </p>
        )}
        <Links team={t} />
        {t.mine && <Reach team={t} mentor={me} />}
      </div>
      <div className={styles.keeper}>
        {t.mentor ? (
          <>
            <p className={t.mine ? styles.yours : "muted"}>
              {t.mine ? "Yours" : `With ${t.mentor}`}
            </p>
            {(t.mine || admin) && (
              <button
                type="button"
                className="link"
                disabled={busy}
                onClick={() => change(false)}
                aria-label={`${t.mine ? "Stop looking after" : "Free"} ${t.name}`}
              >
                {t.mine ? "Stop looking after them" : "Free this team"}
              </button>
            )}
          </>
        ) : (
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() => change(true)}
            aria-label={`Look after ${t.name}`}
          >
            Look after them
          </button>
        )}
      </div>
      <p role="alert" className={styles.problem}>
        {problem}
      </p>
    </li>
  );
}
