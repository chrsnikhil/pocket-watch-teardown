import { useCallback, useEffect, useRef, useState } from "react";
import { Refused } from "@/lib/refused";
import { type Project, type ProjectTexts, textProblem, tidyText } from "./project";

type Edits = Partial<ProjectTexts>;
type Key = keyof ProjectTexts;
const PAUSE = 1200;

const kept = {
  read(key: string): Edits {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "{}") as Edits;
    } catch {
      return {};
    }
  },
  write(key: string, edits: Edits) {
    try {
      if (Object.keys(edits).length) localStorage.setItem(key, JSON.stringify(edits));
      else localStorage.removeItem(key);
    } catch {}
  },
};
const fine = (edits: Edits) =>
  (Object.entries(edits) as [Key, string][]).filter(([k, v]) => !textProblem(k, v));

/**
 * Words typed into a project are saved by themselves a moment later, field by field, so teammates can write at the same time.
 * Until the server has them they are kept on this device. Work by a teammate arrives through `first` when the page refreshes.
 */
export function useDraft(
  first: Project,
  save: (part: Partial<Project>) => Promise<Project>,
  storeAs: string,
) {
  const [saved, setSaved] = useState(first);
  const [edits, setEdits] = useState<Edits>({});
  const [status, setStatus] = useState<"" | "saving" | "saved" | "failed">("");
  const [refusal, setRefusal] = useState("");
  const latest = useRef<Edits>({});
  const sending = useRef<Promise<void>>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  if (Date.parse(first.updated_at) > Date.parse(saved.updated_at)) setSaved(first);

  const change = useCallback(
    (next: Edits) => {
      latest.current = next;
      setEdits(next);
      kept.write(storeAs, next);
    },
    [storeAs],
  );
  const flush = useCallback((): Promise<void> => {
    clearTimeout(timer.current);
    sending.current ??= (async () => {
      await null; // lets sending.current be set before the last line clears it
      try {
        for (let ready = fine(latest.current); ready.length; ready = fine(latest.current)) {
          setStatus("saving");
          setSaved(await save(Object.fromEntries(ready.map(([k, v]) => [k, tidyText(k, v)]))));
          change(
            Object.fromEntries(
              Object.entries(latest.current).filter(
                ([k, v]) => !ready.some(([key, sent]) => key === k && sent === v),
              ),
            ),
          ); // typed again meanwhile: go round once more
          setStatus("saved");
          setRefusal("");
        }
      } catch (e) {
        setStatus("failed");
        setRefusal(e instanceof Refused ? e.message : "");
        throw e;
      } finally {
        sending.current = null;
      }
    })();
    return sending.current;
  }, [save, change]);

  useEffect(() => {
    const quietly = () => {
      flush().catch((e: unknown) => {
        if (!(e instanceof Refused)) console.warn("The project was not saved yet", e);
      });
    };
    const left = kept.read(storeAs);
    if (Object.keys(left).length)
      queueMicrotask(() => {
        change({ ...left, ...latest.current });
        quietly();
      });
    const leaving = () => {
      if (document.hidden) quietly();
    };
    addEventListener("online", quietly);
    document.addEventListener("visibilitychange", leaving);
    return () => {
      clearTimeout(timer.current);
      removeEventListener("online", quietly);
      document.removeEventListener("visibilitychange", leaving);
    };
  }, [flush, change, storeAs]);

  return {
    saved,
    setSaved,
    status,
    refusal,
    flush,
    now: {
      ...saved,
      ...Object.fromEntries(fine(edits).map(([k, v]) => [k, tidyText(k, v)])),
    } as Project,
    unsaved: (Object.keys(edits) as Key[]).filter((k) => textProblem(k, edits[k]!)),
    value: (key: Key) => edits[key] ?? saved[key],
    edit(key: Key, value: string) {
      change({ ...latest.current, [key]: value });
      clearTimeout(timer.current);
      timer.current = setTimeout(() => flush().catch(() => {}), PAUSE);
    },
  };
}
