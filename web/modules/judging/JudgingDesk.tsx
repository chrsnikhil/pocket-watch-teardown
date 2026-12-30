"use client";

import { useCallback, useState } from "react";
import { Refused } from "@/lib/refused";
import admin from "@/modules/admin/Admin.module.css";
import { saveCsv } from "@/modules/admin/saveCsv";
import { AnnouncementText } from "@/modules/announcements/Announcements";
import { dayText, timeText } from "@/modules/event/clock";
import { EVENT } from "@/modules/event/config";
import { HandedIn } from "@/modules/submissions/HandedIn";
import { teamId } from "@/modules/teams/code";
import { useLive } from "@/modules/ui/useLive";
import { useTask } from "@/modules/ui/useTask";
import { JUDGE_TABLES, loadJudgeDesk, saveScore } from "./actions";
import {
  averageText,
  type Criterion,
  type JudgeDesk,
  type JudgedTeam,
  mine,
  outdated,
  readMarks,
  resultRows,
  results,
  total,
} from "./judging";
import styles from "./Judging.module.css";

const when = (iso: string) => `${dayText(new Date(iso))}, ${timeText(new Date(iso))}`;
const VIEWS = {
  all: ["All", () => true],
  open: ["To score", (t) => !mine(t) || outdated(t, mine(t)!)],
  done: ["Scored", (t) => !!mine(t) && !outdated(t, mine(t)!)],
} as const satisfies Record<string, readonly [string, (t: JudgedTeam) => boolean]>;
type View = keyof typeof VIEWS;

/** Every project that was handed in. A judge gives marks; an admin sees where all the marks lead. */
export function JudgingDesk({ first }: { first: JudgeDesk }) {
  const [desk, setDesk] = useState(first);
  const [view, setView] = useState<View>("all");
  const [openTeam, setOpenTeam] = useState<string | null>(null);
  const reload = useCallback(async () => setDesk(await loadJudgeDesk()), []);
  useLive(reload, JUDGE_TABLES);
  const { teams, all, canScore, judges } = desk;
  // the open one stays, although saving its marks moves it to another list
  const shown = teams.filter((t) => t.id === openTeam || VIEWS[view][1](t));
  return (
    <div className={admin.page}>
      <header className={admin.head}>
        <div>
          <h1>Judging</h1>
          <p>
            <strong>
              {teams.length} of {all}
            </strong>{" "}
            teams have handed in
            {canScore && teams.length > 0 && (
              <>
                , and you have scored <strong>{teams.filter(VIEWS.done[1]).length}</strong>
              </>
            )}
            .
          </p>
          <p className="muted">
            Until {when(desk.deadlineAt)}, a team can still hand in a newer version. You are told if
            that happens after you scored it.
          </p>
        </div>
        {judges && (
          <button
            type="button"
            className="button"
            onClick={() => saveCsv("web-works-results", resultRows(desk))}
          >
            Download results
          </button>
        )}
      </header>
      {judges && <Results desk={desk} />}
      {canScore && (
        <fieldset className="choice">
          <legend>Show</legend>
          {(Object.keys(VIEWS) as View[]).map((v) => (
            <label key={v}>
              <input
                type="radio"
                name="view"
                checked={v === view}
                onChange={() => {
                  setView(v);
                  setOpenTeam(null);
                }}
              />
              <span>
                {VIEWS[v][0]} {teams.filter(VIEWS[v][1]).length}
              </span>
            </label>
          ))}
        </fieldset>
      )}
      <ul className={admin.teams} aria-label="Projects">
        {shown.map((t) => {
          const open = t.id === openTeam;
          const { name, live_url } = t.submission.project;
          return (
            <li key={t.id}>
              <div className={admin.projectRow}>
                <button
                  type="button"
                  className={admin.name}
                  aria-expanded={open}
                  onClick={() => setOpenTeam(open ? null : t.id)}
                >
                  <strong>{name}</strong>
                  <span className="muted">
                    {teamId(t.number)} {t.name}, {t.track}
                  </span>
                </button>
                <div className={admin.parts}>
                  {canScore && <span data-in={VIEWS.done[1](t)}>{myWord(t)}</span>}
                </div>
                <div className={admin.remind}>
                  <a
                    href={live_url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Open the live site of ${t.name}`}
                  >
                    Live site
                  </a>
                </div>
              </div>
              {open && <Review team={t} desk={desk} reload={reload} />}
            </li>
          );
        })}
      </ul>
      {!shown.length && (
        <p role="status" className="muted">
          {teams.length ? "None in this list." : "No team has handed in yet."}
        </p>
      )}
    </div>
  );
}
function myWord(t: JudgedTeam) {
  const s = mine(t);
  if (!s) return "Not scored";
  return outdated(t, s) ? "New version, look again" : `${total(s.marks)} of 100`;
}

function Results({ desk: { teams, judges } }: { desk: JudgeDesk }) {
  const names = new Map(judges!.map((j) => [j.id, j.name]));
  const given = teams.reduce((n, t) => n + t.scores.length, 0);
  const wanted = teams.length * names.size;
  return (
    <section aria-labelledby="results">
      <h2 id="results">Results</h2>
      <p>
        {!names.size
          ? "No judge has been invited yet. Do that on the Event page, with the role Judge."
          : given < wanted || !wanted
            ? `Not final: ${given} of ${wanted} marks are in. A team's average can still move.`
            : "Every judge has scored every project handed in so far."}{" "}
        Only admins see this. Judges see their own marks.
      </p>
      {given > 0 && (
        <div className={styles.scroll} tabIndex={0} role="region" aria-labelledby="results">
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Place</th>
                <th scope="col">Team</th>
                <th scope="col">Average</th>
                {[...names].map(([id, name]) => (
                  <th key={id} scope="col">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {results(teams).map(({ team, place, average }) => (
                <tr key={team.id}>
                  <td>{place}</td>
                  <th scope="row">
                    {team.name}
                    <span className="muted">{team.submission.project.name}</span>
                  </th>
                  <td>
                    <strong>{averageText(average)}</strong>
                  </td>
                  {[...names.keys()].map((id) => {
                    const s = team.scores.find((x) => x.judge === id);
                    return (
                      <td key={id}>
                        {s ? total(s.marks) : <span className="muted">Waiting</span>}
                        {s && outdated(team, s) && <span className="muted">older version</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Review({
  team: t,
  desk: { canScore, judges },
  reload,
}: {
  team: JudgedTeam;
  desk: JudgeDesk;
  reload: () => Promise<void>;
}) {
  return (
    <div className={admin.details}>
      <p className="muted">{t.members.join(", ")}</p>
      <HandedIn submission={t.submission} />
      <p className="muted">
        The live site and the code open as they are now. On GitHub or GitLab, compare the dates of
        the commits with the deadline, {when(t.closesAt)}.
      </p>
      <details className={admin.more}>
        <summary>
          Daily check-ins <span className="muted">{t.checkIns.length}</span>
        </summary>
        <ul className={styles.lines}>
          {t.checkIns.map((c) => (
            <li key={`${c.day} ${c.by}`}>
              <span className="muted">
                Day {c.day}, {c.by}
                {c.late && ", late"}
              </span>
              {c.line}
            </li>
          ))}
        </ul>
      </details>
      {t.brief && (
        <details className={admin.more}>
          <summary>The problem this track was given</summary>
          <AnnouncementText body={t.brief} />
        </details>
      )}
      {t.scores
        .filter((s) => !s.mine && s.note)
        .map((s) => (
          <p key={s.judge}>
            <span className="muted">Note by {judges?.find((j) => j.id === s.judge)?.name}: </span>
            {s.note}
          </p>
        ))}
      {canScore && <Scoring team={t} reload={reload} />}
    </div>
  );
}

const EMPTY = Object.fromEntries(EVENT.scoring.map((s) => [s.key, ""])) as Record<
  Criterion,
  string
>;
function Scoring({ team: t, reload }: { team: JudgedTeam; reload: () => Promise<void> }) {
  const { busy, problem, run } = useTask();
  const given = mine(t);
  const [typed, setTyped] = useState(() =>
    given
      ? (Object.fromEntries(
          EVENT.scoring.map(({ key }) => [key, String(given.marks[key])]),
        ) as typeof EMPTY)
      : EMPTY,
  );
  const [note, setNote] = useState(given?.note ?? "");
  const [saved, setSaved] = useState(!!given);
  const marks = readMarks(typed);
  const old = !!given && outdated(t, given); // it can hand in again while this form is open
  const save = () =>
    run(async () => {
      const wrong = EVENT.scoring.find(
        ({ key, points }) => !/^\d+$/.test(typed[key].trim()) || Number(typed[key]) > points,
      );
      if (wrong || !marks)
        throw new Refused(`${wrong?.name}: write a whole number from 0 to ${wrong?.points}.`);
      await saveScore(t.id, t.submission.version, marks, note);
      setSaved(true);
      await reload();
    });
  return (
    <form
      className={styles.form}
      noValidate
      aria-label={`Marks for ${t.name}`}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <h3>Your marks</h3>
      {old && (
        <p className={admin.problem}>
          You scored version {given.version}. The team has handed in version {t.submission.version}{" "}
          since. Look again, then save.
        </p>
      )}
      <div className={styles.marks}>
        {EVENT.scoring.map(({ key, name, points }) => (
          <label key={key} className="field">
            <span>
              {name} <span className="muted">out of {points}</span>
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={points}
              step={1}
              value={typed[key]}
              onChange={(e) => {
                setTyped({ ...typed, [key]: e.target.value });
                setSaved(false);
              }}
            />
          </label>
        ))}
      </div>
      <label className="field">
        <span>
          Note for the organisers <span className="muted">(optional)</span>
        </span>
        <textarea
          rows={3}
          maxLength={1000}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setSaved(false);
          }}
        />
      </label>
      <div className={admin.actions}>
        <button className="button" data-kind="primary" disabled={busy || (saved && !old)}>
          {busy ? "Saving" : saved && !old ? "Saved" : "Save the marks"}
        </button>
        <strong className={styles.total}>
          {marks ? `${total(marks)} of 100` : "Fill in all five"}
        </strong>
        <p role="status" className={admin.problem}>
          {problem}
        </p>
      </div>
    </form>
  );
}
