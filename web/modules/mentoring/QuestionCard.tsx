"use client";

import { whatsApp } from "@/modules/admin/attendance";
import { AnnouncementText } from "@/modules/announcements/Announcements";
import { teamId } from "@/modules/teams/code";
import { useTask } from "@/modules/ui/useTask";
import { claimHelp, finishHelp, releaseHelp, sayInHelp } from "./actions";
import { awaitsMentor, isHelping, type MentoredTeam, type Question, waited } from "./help";
import styles from "./MentorDesk.module.css";
import { Talk, WriteBox } from "./Talk";

function statusOf(q: Question, now: number): string {
  switch (q.status) {
    case "open":
      return `Waiting ${waited(q.since, now)}`;
    case "claimed":
      if (!q.mine) return `With ${q.mentor}`;
      return awaitsMentor(q) ? "They wrote back" : "Yours";
    case "closed":
      return q.closedBy === "mentor" ? `Finished by ${q.mentor}` : "Solved by the team";
  }
}

/** One question, with everything a mentor needs to answer it. */
export function QuestionCard({
  question: q,
  team,
  brief,
  now,
  admin,
  reload,
}: {
  question: Question;
  team: MentoredTeam;
  brief?: string;
  now: number;
  /** An admin may take a question away from the mentor who has it. */
  admin: boolean;
  reload: () => Promise<void>;
}) {
  const { busy, problem, run } = useTask();
  const helping = isHelping(q);
  const act = (work: () => Promise<void>) =>
    run(async () => {
      try {
        await work();
      } finally {
        await reload();
      }
    });
  const id = `question-${q.id}`;
  const take = async () => {
    if (await act(() => claimHelp(q.id)))
      requestAnimationFrame(() => document.getElementById(id)?.focus()); // it has moved to the top
  };
  return (
    <li id={id} tabIndex={-1} className={styles.card} data-helping={helping}>
      <header>
        <h3>
          {team.name} <span className={styles.id}>{teamId(team.number)}</span>
        </h3>
        <p className={styles.status} data-status={q.status} data-turn={helping && awaitsMentor(q)}>
          {statusOf(q, now)}
        </p>
      </header>
      <p className={styles.body}>{q.body}</p>
      <p className="muted">
        {q.by}, {team.track}
        {team.project && `, building ${team.project}`}
      </p>
      {q.status === "open" && <Before question={q} team={team} />}
      <Talk messages={q.messages} now={now} reader="mentor" />
      {q.status !== "closed" && <Background team={team} brief={brief} />}
      {q.status === "open" && (
        <div className={styles.row}>
          <button
            type="button"
            className="button"
            data-kind="primary"
            disabled={busy}
            onClick={take}
          >
            I will help
          </button>
        </div>
      )}
      {helping && (
        <>
          <Reach team={team} about={q.body} mentor={q.mentor!} />
          <WriteBox
            label="Write to the team"
            placeholder="What does the browser's console say when it fails?"
            send="Send"
            busy={busy}
            onSend={(words) => act(() => sayInHelp(q.id, words))}
            finish={(words) => act(() => finishHelp(q.id, words))}
          >
            <button
              type="button"
              className="link"
              disabled={busy}
              onClick={() => act(() => releaseHelp(q.id))}
            >
              Give it back
            </button>
          </WriteBox>
        </>
      )}
      {admin && q.status === "claimed" && !q.mine && (
        <div className={styles.row}>
          <button
            type="button"
            className="link"
            disabled={busy}
            onClick={() => act(() => releaseHelp(q.id))}
          >
            Take it away from {q.mentor}
          </button>
        </div>
      )}
      <p role="alert" className={styles.problem}>
        {problem}
      </p>
    </li>
  );
}

/** Who already knows this team, so that the right mentor takes the question. */
function Before({ question: q, team }: { question: Question; team: MentoredTeam }) {
  const notes = [
    team.mine
      ? "You look after this team."
      : team.mentor && `${team.mentor} looks after this team.`,
    q.mentor && `${q.mine ? "You" : q.mentor} helped before, and the team is still stuck.`,
  ].filter(Boolean);
  return notes.length > 0 && <p className={styles.note}>{notes.join(" ")}</p>;
}

/** Ways to speak with a team directly. The database sends the number only to the mentor who is helping. */
export function Reach({
  team,
  about,
  mentor,
}: {
  team: MentoredTeam;
  about?: string;
  mentor: string;
}) {
  if (!team.phone)
    return <p className="muted">This team gave no phone number. Write to them here.</p>;
  const chat = whatsApp(
    team.phone,
    `Hi ${team.name}! This is ${mentor} from Web Works. ${about ? `You asked: "${about}"` : "How is your project going?"}`,
  );
  return (
    <p className={styles.row}>
      {chat && (
        <a href={chat} target="_blank" rel="noreferrer">
          Write on WhatsApp
        </a>
      )}
      <a href={`tel:${team.phone.replace(/[^\d+]/g, "")}`}>Call {team.phone}</a>
    </p>
  );
}

/** What to know before answering: the project, the problem it answers, and the team's own words from each day. */
function Background({ team, brief }: { team: MentoredTeam; brief?: string }) {
  if (!team.pitch && !team.live && !team.repo && !team.lines.length && !brief) return null;
  return (
    <>
      <Links team={team} />
      <details className={styles.more}>
        <summary>About this team</summary>
        <dl>
          {team.pitch && (
            <div>
              <dt>{team.project || "Their project"}</dt>
              <dd>{team.pitch}</dd>
            </div>
          )}
          {team.lines.length > 0 && (
            <div>
              <dt>What they have done so far</dt>
              {team.lines.map((l, i) => (
                <dd key={i}>
                  Day {l.day}, {l.by}: {l.line}
                  {l.stuck && <strong> Stuck</strong>}
                </dd>
              ))}
            </div>
          )}
          {brief && (
            <div>
              <dt>The problem their track was given</dt>
              <dd>
                <AnnouncementText body={brief} />
              </dd>
            </div>
          )}
        </dl>
      </details>
    </>
  );
}
export const Links = ({ team: { live, repo } }: { team: MentoredTeam }) =>
  (live || repo) && (
    <p className={styles.row}>
      {live && (
        <a href={live} target="_blank" rel="noreferrer">
          Live site
        </a>
      )}
      {repo && (
        <a href={repo} target="_blank" rel="noreferrer">
          Code
        </a>
      )}
    </p>
  );
