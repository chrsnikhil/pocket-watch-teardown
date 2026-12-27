"use client";

import { useTask } from "@/modules/ui/useTask";
import { dayText, timeText } from "@/modules/event/clock";
import { download } from "./actions";
import { FILES, type Submission, TEXTS } from "./project";
import styles from "./Project.module.css";

/** A version exactly as it was handed in. */
export function HandedIn({ submission: { version, by, at, project } }: { submission: Submission }) {
  const { busy, problem, run } = useTask();
  return (
    <div className={styles.handed}>
      <p>
        <strong>Version {version}</strong>, handed in by {by}, {dayText(new Date(at))},{" "}
        {timeText(new Date(at))}
      </p>
      <dl>
        {TEXTS.map(
          ({ key, label, kind }) =>
            project[key] && (
              <div key={key}>
                <dt>{label}</dt>
                <dd>
                  {kind === "link" ? (
                    <a href={project[key]} target="_blank" rel="noreferrer">
                      {project[key].replace(/^https?:\/\//, "")}
                    </a>
                  ) : (
                    project[key]
                  )}
                </dd>
              </div>
            ),
        )}
        {FILES.map(({ key, label }) => {
          const file = project[key];
          return (
            file && (
              <div key={key}>
                <dt>{label}</dt>
                <dd>
                  <button
                    type="button"
                    className="link"
                    disabled={busy}
                    onClick={() => run(() => download(file))}
                  >
                    {file.name}
                  </button>
                </dd>
              </div>
            )
          );
        })}
      </dl>
      <p role="status" className={styles.problem}>
        {problem}
      </p>
    </div>
  );
}
