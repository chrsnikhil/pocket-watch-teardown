"use client";

import { useRouter } from "next/navigation";
import { AnnouncementText } from "@/modules/announcements/Announcements";
import { useTask } from "@/modules/ui/useTask";
import { askForHelp, closeHelp } from "./actions";
import type { HelpRequest } from "./help";
import styles from "./Mentoring.module.css";

const STATUS = ({ status, mentor, answer }: HelpRequest) =>
  status === "open"
    ? "Waiting for a mentor"
    : status === "claimed"
      ? `${mentor} is on it, and may call or message your leader`
      : answer
        ? `Answered by ${mentor}`
        : "Solved";

/** Ask at any time. "Stuck" in a check-in arrives in the same list. */
export function AskMentor({ requests }: { requests: HelpRequest[] }) {
  const router = useRouter();
  const { busy, problem, run } = useTask();
  const ask = (form: HTMLFormElement) =>
    run(async () => {
      await askForHelp(String(new FormData(form).get("body")));
      form.reset();
      router.refresh();
    });
  return (
    <>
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
            <li key={r.id} data-status={r.status}>
              <div>
                <p>{r.body}</p>
                <p className={styles.status}>{STATUS(r)}</p>
                {r.answer && <AnnouncementText body={r.answer} />}
              </div>
              {r.status !== "closed" && (
                <button
                  type="button"
                  className="link"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await closeHelp(r.id);
                      router.refresh();
                    })
                  }
                >
                  We solved it
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
