"use client";

import { useEffect, useRef, useState } from "react";
import { Refused } from "@/lib/refused";
import { useTask } from "@/modules/ui/useTask";
import { download, tidyAway, upload } from "./actions";
import { checkFile } from "./checkFile";
import { type FilePart, sizeText, type StoredFile } from "./project";
import styles from "./Project.module.css";

/** One file of the project. A new one replaces the old only after it has arrived whole. Files can also be dropped on it. */
export function FileField({
  team,
  part,
  file,
  save,
}: {
  team: string;
  part: FilePart;
  file: StoredFile | null;
  save: (file: StoredFile) => Promise<void>;
}) {
  const { busy, problem, run } = useTask();
  const [share, setShare] = useState<number | null>(null);
  const [failed, setFailed] = useState<File | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const id = `project-${part.key}`;

  const send = (chosen: File) =>
    run(async () => {
      setFailed(null);
      const wrong = await checkFile(part.key, chosen);
      if (wrong) throw new Refused(wrong);
      try {
        setShare(0);
        const stored = await upload(team, part.key, chosen, setShare);
        try {
          await save(stored);
        } catch (e) {
          await tidyAway([stored]);
          throw e;
        }
        await tidyAway([file]);
      } catch (e) {
        if (!(e instanceof Refused)) setFailed(chosen);
        throw e;
      } finally {
        setShare(null);
      }
    });
  const take = () => {
    const chosen = picker.current?.files?.[0];
    if (picker.current) picker.current.value = "";
    if (chosen) send(chosen);
  };
  const early = useRef(take);
  useEffect(() => {
    queueMicrotask(() => early.current());
  }, []); // a file chosen before this code had loaded

  return (
    <div className={`field ${styles.file}`} data-busy={share !== null}>
      <span>
        <span id={id}>{part.label}</span>
        {part.optional && <span className="muted"> (optional)</span>}
      </span>
      <div className={styles.drop}>
        <input
          ref={picker}
          type="file"
          accept={Object.keys(part.types)
            .map((t) => `.${t}`)
            .join()}
          aria-labelledby={id}
          aria-describedby={`${id}-hint`}
          disabled={busy}
          onChange={take}
        />
        <span className="button" aria-hidden="true">
          {file ? "Replace" : "Choose file"}
        </span>
        <span className={styles.name}>
          {share !== null ? (
            share < 1 ? (
              `Sending, ${Math.round(share * 100)}%`
            ) : (
              "Almost there"
            )
          ) : file ? (
            <>
              {file.name} <span className="muted">{sizeText(file.size)}</span>
            </>
          ) : (
            <span className="muted">or drop it here</span>
          )}
        </span>
        {share !== null && <progress value={share} max={1} aria-label={`Sending ${part.label}`} />}
      </div>
      <small id={`${id}-hint`} role={problem ? "alert" : undefined} data-problem={!!problem}>
        {problem || part.hint}
      </small>
      {(failed || file) && (
        <div className={styles.links}>
          {failed && (
            <button type="button" className="link" disabled={busy} onClick={() => send(failed)}>
              Send {failed.name} again
            </button>
          )}
          {file && share === null && (
            <button type="button" className="link" onClick={() => run(() => download(file))}>
              Download what we have
            </button>
          )}
        </div>
      )}
    </div>
  );
}
