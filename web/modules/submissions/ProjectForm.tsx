"use client";

import { useState } from "react";
import { Refused } from "@/lib/refused";
import { dayText, timeText } from "@/modules/event/clock";
import { useTask } from "@/modules/ui/useTask";
import { type ProjectActions, tidyAway } from "./actions";
import { FileField } from "./FileField";
import { ReadyGauge } from "./ReadyGauge";
import {
  changes,
  EMPTY_PROJECT,
  FILES,
  isDone,
  missing,
  type Project,
  REQUIRED,
  type Submission,
  TEXTS,
  textProblem,
} from "./project";
import styles from "./Project.module.css";
import { useDraft } from "./useDraft";

const inWords = new Intl.ListFormat("en-IN");
const when = (iso: string) => `${dayText(new Date(iso))}, ${timeText(new Date(iso))}`;

/** Fill in, watch the list complete, hand in. The same form serves an organiser who is helping a team. */
export function ProjectForm({
  team,
  project,
  submission,
  actions,
  closes,
  onHandedIn,
}: {
  team: string;
  project: Project | null;
  submission: Submission | null;
  actions: ProjectActions;
  closes: string;
  onHandedIn: () => void | Promise<void>;
}) {
  const draft = useDraft(project ?? EMPTY_PROJECT, actions.save, `web-works-project-${team}`);
  const { now, unsaved } = draft;
  const { busy, problem, run } = useTask();
  const [touched, setTouched] = useState<string[]>([]);
  const gaps = missing(now);
  const different = submission ? changes(now, submission.project) : [];

  const handIn = () =>
    run(async () => {
      setTouched(TEXTS.map((t) => t.key));
      await draft.flush();
      const wrong = TEXTS.filter((t) => unsaved.includes(t.key));
      const left = missing(draft.now);
      if (wrong.length)
        throw new Refused(
          `Correct this first: ${inWords.format(wrong.map((t) => t.label.toLowerCase()))}.`,
        );
      if (left.length)
        throw new Refused(
          `Still needed: ${inWords.format(left.map((t) => t.label.toLowerCase()))}.`,
        );
      await actions.handIn();
      await tidyAway(
        [submission?.project.slides, submission?.project.zip].filter(
          (old) => old && old.path !== now.slides?.path && old.path !== now.zip?.path,
        ),
      );
      await onHandedIn();
    });

  return (
    <div className={styles.project}>
      <div className={styles.fields}>
        {TEXTS.map(({ key, label, hint, max, kind, optional }) => {
          const value = draft.value(key);
          const wrong = touched.includes(key) ? textProblem(key, value) : "";
          const id = `project-${key}`;
          const shared = {
            id,
            name: key,
            value,
            maxLength: kind === "link" ? undefined : max,
            "aria-invalid": !!wrong,
            "aria-describedby": `${id}-hint`,
            onChange: (e: { target: { value: string } }) => draft.edit(key, e.target.value),
            onBlur: () => {
              setTouched((all) => (all.includes(key) ? all : [...all, key]));
              draft.flush().catch(() => {});
            },
          };
          return (
            <div key={key} className="field">
              <label htmlFor={id}>
                {label}
                {optional && <span className="muted"> (optional)</span>}
              </label>
              {kind === "text" ? (
                <textarea rows={5} {...shared} />
              ) : (
                <input
                  type="text"
                  inputMode={kind === "link" ? "url" : undefined}
                  autoCapitalize={kind === "link" ? "none" : undefined}
                  spellCheck={kind !== "link"}
                  autoComplete="off"
                  {...shared}
                />
              )}
              <small id={`${id}-hint`} data-problem={!!wrong}>
                {wrong ||
                  (kind !== "link" && value.length > max * 0.8
                    ? `${max - value.length} characters left`
                    : hint)}
              </small>
            </div>
          );
        })}
        {FILES.map((part) => (
          <FileField
            key={part.key}
            team={team}
            part={part}
            file={draft.saved[part.key]}
            save={async (file) => {
              draft.setSaved(await actions.save({ [part.key]: file }));
            }}
          />
        ))}
      </div>

      <aside className={styles.side} aria-label="Handing in">
        <ReadyGauge done={REQUIRED.length - gaps.length} of={REQUIRED.length} />
        <ul className={styles.list}>
          {REQUIRED.map(({ key, label }) => (
            <li key={key} data-done={isDone(now, key)}>
              <span className="sr-only">{isDone(now, key) ? "Done: " : "Missing: "}</span>
              {label}
            </li>
          ))}
        </ul>
        {submission && (
          <p className={styles.sent}>
            <strong>Version {submission.version} is in.</strong> Handed in by {submission.by},{" "}
            {when(submission.at)}.
            {different.length > 0 && (
              <>
                {" "}
                You have changed the {inWords.format(different)} since then, so hand in again to
                send it.
              </>
            )}
          </p>
        )}
        <button
          type="button"
          className="button"
          data-kind="primary"
          disabled={busy || (!!submission && !different.length && !unsaved.length)}
          onClick={handIn}
        >
          {busy
            ? "Handing in"
            : submission
              ? different.length
                ? "Hand in again"
                : "Handed in"
              : "Hand in the project"}
        </button>
        <p role="status" className={styles.problem}>
          {problem}
        </p>
        <p className="muted">
          Hand in as often as you like until {when(closes)}. The last version counts.
        </p>
        <p role="status" className="muted" data-testid="draft-status">
          {draft.status === "saving"
            ? "Saving"
            : draft.status === "saved"
              ? "All changes saved."
              : ""}
          {draft.status === "failed" && (
            <span className={styles.problem}>
              {draft.refusal ||
                "Not saved yet. Your words are kept on this device and will be sent when the connection is back."}{" "}
              <button
                type="button"
                className="link"
                onClick={() => {
                  draft.flush().catch(() => {});
                }}
              >
                Try now
              </button>
            </span>
          )}
        </p>
      </aside>
    </div>
  );
}
