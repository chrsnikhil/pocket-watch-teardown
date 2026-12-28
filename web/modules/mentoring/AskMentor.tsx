"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { lookForNews } from "@/modules/teams/news";
import { useLive } from "@/modules/ui/useLive";
import { useTask } from "@/modules/ui/useTask";
import { askAgain, askForHelp, closeHelp, sayInHelp, TALK_TABLES } from "./actions";
import type { HelpRequest } from "./help";
import styles from "./Mentoring.module.css";
import { Talk, WriteBox } from "./Talk";

const STATUS = ({ status, mentor, closedBy }: HelpRequest) => {
  switch (status) {
    case "open":
      return "Waiting for a mentor";
    case "claimed":
      return `${mentor} is helping you, and may call your leader`;
    case "closed":
      return closedBy === "mentor" ? `Finished by ${mentor}` : "Solved";
  }
};

/** Ask at any time. "Stuck" in a check-in arrives in the same list. */
export function AskMentor({
  requests,
  mentor,
  now,
}: {
  requests: HelpRequest[];
  /** Who looks after this team, if somebody does. */
  mentor: string | null;
  now: number;
}) {
  const router = useRouter();
  const { busy, problem, run } = useTask();
  const reload = useCallback(() => router.refresh(), [router]);
  // only a team in the middle of a question keeps a line open, because the free plan has 200 for everybody
  const talking = requests.some((r) => r.status !== "closed");
  const look = useCallback(() => lookForNews(reload), [reload]);
  useLive(look, talking ? TALK_TABLES : []);
  const ask = (form: HTMLFormElement) =>
    run(async () => {
      await askForHelp(String(new FormData(form).get("body")));
      form.reset();
      reload();
    });
  return (
    <>
      {mentor && (
        <p>
          {mentor} looks after your team, and may call your leader to ask how the project is going.
        </p>
      )}
      <form
        className={styles.ask}
        onSubmit={(e) => {
          e.preventDefault();
          ask(e.currentTarget);
        }}
      >
        <label className="field">
          <span>What are you stuck on?</span>
          <textarea
            name="body"
            rows={3}
            required
            minLength={5}
            maxLength={500}
            placeholder="Our login page shows a CORS error when it calls the API. We tried adding a header in the browser."
          />
        </label>
        <button className="button" disabled={busy}>
          Ask a mentor
        </button>
        <p role="status" className={styles.problem}>
          {problem}
        </p>
      </form>
      {requests.length > 0 && (
        <ul className={styles.mine}>
          {requests.map((r) => (
            <Request key={r.id} request={r} now={now} reload={reload} />
          ))}
        </ul>
      )}
    </>
  );
}

function Request({
  request: r,
  now,
  reload,
}: {
  request: HelpRequest;
  now: number;
  reload: () => void;
}) {
  const { busy, problem, run } = useTask();
  const [writing, setWriting] = useState(false);
  const act = (work: () => Promise<void>) =>
    run(async () => {
      try {
        await work();
        setWriting(false);
      } finally {
        reload();
      }
    });
  const closed = r.status === "closed";
  const solved = !closed && (
    <button
      type="button"
      className="link"
      disabled={busy}
      onClick={() => act(() => closeHelp(r.id))}
    >
      We solved it
    </button>
  );
  return (
    <li data-status={r.status}>
      <p className={styles.question}>{r.body}</p>
      <p className={styles.status}>{STATUS(r)}</p>
      <Talk messages={r.messages} now={now} reader="team" />
      {writing || r.status === "claimed" ? (
        <WriteBox
          label={
            closed ? "What still does not work?" : r.mentor ? `Write to ${r.mentor}` : "Add to this"
          }
          send={closed ? "Ask again" : "Send"}
          busy={busy}
          onSend={(words) => act(() => (closed ? askAgain : sayInHelp)(r.id, words))}
        >
          {solved}
        </WriteBox>
      ) : (
        <div className={styles.actions}>
          <button type="button" className="link" onClick={() => setWriting(true)}>
            {closed ? "Still stuck? Ask again" : "Add something"}
          </button>
          {solved}
        </div>
      )}
      <p role="alert" className={styles.problem}>
        {problem}
      </p>
    </li>
  );
}
