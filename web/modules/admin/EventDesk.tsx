"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Refused } from "@/lib/refused";
import { AnnouncementText } from "@/modules/announcements/Announcements";
import { dayText, timeText } from "@/modules/event/clock";
import { EVENT } from "@/modules/event/config";
import { useTask } from "@/modules/ui/useTask";
import {
  announce,
  inviteOrganiser,
  removeOrganiser,
  saveBrief,
  saveTimes,
  withdraw,
} from "./actions";
import styles from "./Admin.module.css";
import { fromIndiaField, toIndiaField } from "./attendance";
import { type Change, changeText } from "./changes";
import type { EventDeskData } from "./read";

const when = (iso: string) => `${dayText(new Date(iso))}, ${timeText(new Date(iso))}`;

/** Runs a change, then reads the page again so that it shows what the database now holds. */
function useChange() {
  const router = useRouter();
  const { run, ...state } = useTask();
  return {
    ...state,
    change: (work: () => Promise<unknown>) =>
      run(async () => {
        await work();
        router.refresh();
      }),
  };
}
const onSubmit =
  (work: (form: FormData, element: HTMLFormElement) => void) =>
  (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    work(new FormData(e.currentTarget), e.currentTarget);
  };

export function EventDesk({ times, news, staff, briefs, changes }: EventDeskData) {
  return (
    <div className={styles.page}>
      <h1>Event</h1>
      <News news={news} />
      <Briefs briefs={briefs} />
      <Times times={times} />
      <Organisers staff={staff} />
      <Changes changes={changes} />
    </div>
  );
}

function News({ news }: Pick<EventDeskData, "news">) {
  const { busy, problem, change } = useChange();
  return (
    <section>
      <h2>News</h2>
      <form
        className={styles.actions}
        onSubmit={onSubmit((form, element) =>
          change(async () => {
            await announce(String(form.get("body")));
            element.reset();
          }),
        )}
      >
        <label className="field" data-wide>
          <span>Message to every student</span>
          <textarea
            name="body"
            rows={3}
            required
            maxLength={600}
            placeholder="The Google Meet starts at 6 PM: https://meet.google.com/..."
          />
        </label>
        <button className="button" data-kind="primary" disabled={busy}>
          Post
        </button>
        <p role="status" className={styles.problem}>
          {problem}
        </p>
      </form>
      <ul className={styles.list}>
        {news.map((n) => (
          <li key={n.id}>
            <div>
              <AnnouncementText body={n.body} />
              <span className="muted">{when(n.created_at)}</span>
            </div>
            <button
              type="button"
              className={styles.link}
              disabled={busy}
              onClick={() => change(() => withdraw(n.id))}
            >
              Withdraw
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Times({ times }: Pick<EventDeskData, "times">) {
  const { busy, problem, change } = useChange();
  const save = (form: FormData) =>
    change(async () => {
      const start = fromIndiaField(String(form.get("start")));
      const deadline = fromIndiaField(String(form.get("deadline")));
      if (deadline <= start) throw new Refused("The deadline has to be after the start.");
      await saveTimes(start, deadline);
    });
  return (
    <section>
      <h2>Times</h2>
      <p>
        Check-ins follow these times: each day opens at the start time, closes 15 hours later and
        accepts late check-ins for 10 more. Day 3 ends at the deadline. All times are India time.
      </p>
      <form
        key={times.starts_at + times.deadline_at}
        className={styles.actions}
        onSubmit={onSubmit(save)}
      >
        <label className="field">
          <span>Start</span>
          <input
            type="datetime-local"
            name="start"
            required
            defaultValue={toIndiaField(times.starts_at)}
          />
        </label>
        <label className="field">
          <span>Deadline</span>
          <input
            type="datetime-local"
            name="deadline"
            required
            defaultValue={toIndiaField(times.deadline_at)}
          />
        </label>
        <button className="button" disabled={busy}>
          Save times
        </button>
        <p role="status" className={styles.problem}>
          {problem}
        </p>
      </form>
    </section>
  );
}

function Briefs({ briefs }: Pick<EventDeskData, "briefs">) {
  const written = briefs.filter((b) => b.body).length;
  return (
    <section>
      <h2>Problem statements</h2>
      <p>
        Each team sees only its own track&apos;s problem, and only once the hackathon has started.{" "}
        {written ? `${written} of ${briefs.length} are written.` : "None is written yet."} A track
        without one is open: teams choose their own problem.
      </p>
      <div>
        {briefs.map((b) => (
          <Brief key={b.track} {...b} />
        ))}
      </div>
    </section>
  );
}
function Brief({ track, body }: EventDeskData["briefs"][number]) {
  const { busy, problem, change } = useChange();
  const [text, setText] = useState(body);
  return (
    <details className={styles.more}>
      <summary>
        {track}
        <span className="muted">{body ? "Written" : "Open track"}</span>
      </summary>
      <form
        className={styles.actions}
        onSubmit={onSubmit(() => change(() => saveBrief(track, text)))}
      >
        <label className="field" data-wide>
          <span className="sr-only">Problem for {track}</span>
          <textarea
            rows={7}
            maxLength={4000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="What to build, for whom, and what a good answer does. Links become clickable."
          />
        </label>
        <button className="button" data-kind="primary" disabled={busy || text.trim() === body}>
          Save
        </button>
        <p role="status" className={styles.problem}>
          {problem}
        </p>
      </form>
    </details>
  );
}

const ROLES = {
  admin: "Admin, can change everything",
  mentor: "Mentor, answers questions",
  judge: "Judge, scores the projects",
} as const;
function Organisers({ staff }: Pick<EventDeskData, "staff">) {
  const router = useRouter();
  const { busy, problem, change } = useChange();
  const [invited, setInvited] = useState<{ name: string; email: string; code: string } | null>(
    null,
  );
  const invite = (form: FormData, element: HTMLFormElement) =>
    change(async () => {
      const [email, name, role] = ["email", "name", "role"].map((k) => String(form.get(k)));
      setInvited({ name, email, code: await inviteOrganiser(email, name, role) });
      element.reset();
    });
  return (
    <section>
      <h2>Organisers</h2>
      <p>
        Only people on this list can open this site. Removing someone signs them out of everything
        at once.
      </p>
      <ul className={styles.list}>
        {staff.map(({ email, name, role, you }) => (
          <li key={email + role}>
            <div>
              {name || email}
              {you && " (you)"}
              <br />
              <span className="muted">
                {name && `${email}, `}
                {ROLES[role as keyof typeof ROLES]}
              </span>
            </div>
            {you ? (
              <button
                type="button"
                className={styles.link}
                disabled={busy}
                onClick={() =>
                  change(async () => {
                    const code = await inviteOrganiser(email, name, role);
                    router.push(`/invite#${code}`); // an invitation to yourself sets a new password
                  })
                }
              >
                Change my password
              </button>
            ) : (
              <button
                type="button"
                className={styles.link}
                disabled={busy}
                aria-label={`Remove ${name || email} as ${role}`}
                onClick={() => change(() => removeOrganiser(email, role))}
              >
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
      <form className={styles.actions} onSubmit={onSubmit(invite)}>
        <label className="field">
          <span>Name</span>
          <input name="name" required maxLength={80} autoComplete="off" />
        </label>
        <label className="field">
          <span>Email</span>
          <input type="email" name="email" required autoComplete="off" />
        </label>
        <fieldset className="choice">
          <legend>Role</legend>
          {["admin", "mentor", "judge"].map((r) => (
            <label key={r}>
              <input type="radio" name="role" value={r} defaultChecked={r === "mentor"} />
              <span>{r[0].toUpperCase() + r.slice(1)}</span>
            </label>
          ))}
        </fieldset>
        <button className="button" disabled={busy}>
          Make an invitation
        </button>
        <p role="status" className={styles.problem}>
          {problem}
        </p>
      </form>
      {invited && <Invitation {...invited} />}
    </section>
  );
}
function Invitation({ name, email, code }: { name: string; email: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const text = `Hi ${name}! You are invited to the ${EVENT.name} organisers' site. Open this link and choose a password: ${location.origin}/invite#${code}\nIt works once, for seven days. Please do not share it.`;
  return (
    <div className={styles.panel} role="status">
      <p>
        Invitation for {name}: <strong className={styles.code}>{code}</strong>
        <br />
        <span className="muted">Shown only now. It works once, for seven days.</span>
      </p>
      <div className={styles.actions}>
        <button
          type="button"
          className="button"
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setCopied(true);
          }}
        >
          {copied ? "Copied" : "Copy the message"}
        </button>
        <a
          href={`mailto:${email}?subject=${encodeURIComponent(`${EVENT.name} organisers`)}&body=${encodeURIComponent(text)}`}
        >
          Email it
        </a>
      </div>
    </div>
  );
}

const FEW = 8;
function Changes({ changes }: { changes: Change[] }) {
  const [all, setAll] = useState(false);
  return (
    <section>
      <h2>Record of changes</h2>
      <ul className={styles.list}>
        {changes.slice(0, all ? undefined : FEW).map((c) => (
          <li key={c.id}>
            <div>
              {changeText(c)}
              <br />
              <span className="muted">
                {when(c.at)}, {c.actor?.includes("@") ? c.actor : "website setup"}
              </span>
            </div>
          </li>
        ))}
      </ul>
      {changes.length > FEW && !all && (
        <button type="button" className="button" onClick={() => setAll(true)}>
          Show more
        </button>
      )}
    </section>
  );
}
