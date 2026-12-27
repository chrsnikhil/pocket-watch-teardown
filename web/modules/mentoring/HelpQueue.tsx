"use client";

import { useCallback, useState } from "react";
import { useLive } from "@/modules/admin/useLive";
import { whatsApp } from "@/modules/admin/attendance";
import admin from "@/modules/admin/Admin.module.css";
import { AnnouncementText } from "@/modules/announcements/Announcements";
import { teamId } from "@/modules/teams/code";
import { useTask } from "@/modules/ui/useTask";
import { answerHelp, claimHelp, loadQueue, releaseHelp } from "./actions";
import { type HelpItem, waited } from "./help";
import styles from "./Mentoring.module.css";

const VIEWS = { waiting: "Waiting", taken: "Being helped", done: "Answered today" } as const;
type View = keyof typeof VIEWS;
const viewOf = ({ status }: HelpItem): View =>
  status === "open" ? "waiting" : status === "claimed" ? "taken" : "done";

/** Every open question, longest wait first. Taking one shows the team's phone number and hides the question from other mentors. */
export function HelpQueue({ first, readAt }: { first: HelpItem[]; readAt: number }) {
  const [{ items, now }, setQueue] = useState({ items: first, now: readAt });
  const [view, setView] = useState<View>("waiting");
  const reload = useCallback(async () => {
    const next = await loadQueue();
    setQueue({ items: next, now: Date.now() });
  }, []);
  const live = useLive(reload, ["help_requests", "check_ins"]);
  const mine = items.filter((i) => i.mine && i.status === "claimed");
  const shown = items.filter((i) => viewOf(i) === view && !mine.includes(i));
  const waiting = items.filter((i) => i.status === "open").length;

  return (
    <div className={admin.page}>
      <header className={admin.head}>
        <div>
          <h1>Help</h1>
          <p>
            {waiting ? (
              <>
                <strong>
                  {waiting} team{waiting > 1 ? "s are" : " is"}
                </strong>{" "}
                waiting for a mentor.
              </>
            ) : (
              "Nobody is waiting."
            )}{" "}
            <span className="muted">{live ? "Updates by itself." : "Checked every minute."}</span>
          </p>
        </div>
      </header>
      {mine.length > 0 && (
        <section className={styles.taken}>
          <h2>You are helping</h2>
          <ul className={styles.queue}>
            {mine.map((i) => (
              <Question key={i.id} item={i} now={now} reload={reload} />
            ))}
          </ul>
        </section>
      )}
      <fieldset className="choice">
        <legend>Show</legend>
        {(Object.keys(VIEWS) as View[]).map((v) => (
          <label key={v}>
            <input type="radio" name="view" checked={v === view} onChange={() => setView(v)} />
            <span>
              {VIEWS[v]} {items.filter((i) => viewOf(i) === v && !mine.includes(i)).length}
            </span>
          </label>
        ))}
      </fieldset>
      <ul className={styles.queue}>
        {shown.map((i) => (
          <Question key={i.id} item={i} now={now} reload={reload} />
        ))}
      </ul>
      {!shown.length && (
        <p className="muted">
          {view === "waiting"
            ? "New questions appear here by themselves. Keep this page open."
            : "Nothing here yet."}
        </p>
      )}
    </div>
  );
}

function Question({
  item: i,
  now,
  reload,
}: {
  item: HelpItem;
  now: number;
  reload: () => Promise<void>;
}) {
  const { busy, problem, run } = useTask();
  const mine = i.mine && i.status === "claimed";
  const act = (work: () => Promise<void>) =>
    run(async () => {
      try {
        await work();
      } finally {
        await reload();
      }
    });
  const chat =
    mine &&
    whatsApp(
      i.phone,
      `Hi ${i.team.name}! I am ${i.claimedName}, a mentor. You wrote: "${i.body}". `,
    );
  return (
    <li data-mine={mine} data-status={i.status}>
      <div className={styles.head}>
        <h3>
          {teamId(i.team.number)} {i.team.name}
        </h3>
        <span className={styles.status}>
          {i.status === "open"
            ? `Waiting ${waited(i.createdAt, now)}`
            : i.status === "claimed"
              ? mine
                ? "Yours"
                : `With ${i.claimedName}`
              : i.claimedName
                ? `Answered by ${i.claimedName}`
                : "Solved by the team"}
        </span>
      </div>
      <p className={styles.body}>{i.body}</p>
      <p className="muted">
        {i.by}, {i.team.track}
        {i.team.project && `, building ${i.team.project}`}
      </p>
      {(i.team.live || i.team.repo) && (
        <div className={styles.links}>
          {i.team.live && (
            <a href={i.team.live} target="_blank" rel="noreferrer">
              Live site
            </a>
          )}
          {i.team.repo && (
            <a href={i.team.repo} target="_blank" rel="noreferrer">
              Code
            </a>
          )}
        </div>
      )}
      {i.answer && <AnnouncementText body={i.answer} />}
      {i.lines.length > 0 && i.status !== "closed" && (
        <details>
          <summary>What this team has done so far</summary>
          <ul>
            {i.lines.map((l, n) => (
              <li key={n}>
                Day {l.day}, {l.name}: {l.line}
              </li>
            ))}
          </ul>
        </details>
      )}
      {i.status === "open" && (
        <div className={styles.actions}>
          <button
            type="button"
            className="button"
            data-kind="primary"
            disabled={busy}
            onClick={() => act(() => claimHelp(i.id))}
          >
            I will help
          </button>
        </div>
      )}
      {mine && (
        <form
          className={styles.actions}
          onSubmit={(e) => {
            e.preventDefault();
            const answer = String(new FormData(e.currentTarget).get("answer"));
            act(() => answerHelp(i.id, answer));
          }}
        >
          <div className={styles.links}>
            {chat && (
              <a href={chat} target="_blank" rel="noreferrer">
                Write on WhatsApp
              </a>
            )}
            {i.phone ? (
              <a href={`tel:${i.phone.replace(/[^\d+]/g, "")}`}>Call {i.phone}</a>
            ) : (
              <span className="muted">This team gave no phone number. Answer here.</span>
            )}
          </div>
          <label className="field">
            <span>Your answer, shown on the team&apos;s page</span>
            <textarea
              name="answer"
              rows={3}
              maxLength={1000}
              placeholder="Add the CORS header in your API, not in the browser: https://developer.mozilla.org/..."
            />
          </label>
          <button className="button" data-kind="primary" disabled={busy}>
            Send and close
          </button>
          <button
            type="button"
            className="link"
            disabled={busy}
            onClick={() => act(() => releaseHelp(i.id))}
          >
            Give it back
          </button>
        </form>
      )}
      {i.status === "claimed" && !mine && i.phone && (
        <div className={styles.actions}>
          <button
            type="button"
            className="link"
            disabled={busy}
            onClick={() => act(() => releaseHelp(i.id))}
          >
            Take it away from {i.claimedName}
          </button>
        </div>
      )}
      {problem && (
        <p role="alert" className={styles.problem}>
          {problem}
        </p>
      )}
    </li>
  );
}
