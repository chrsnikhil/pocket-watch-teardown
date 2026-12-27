"use client";

import { useEffect, useRef, useState } from "react";
import type { Day } from "@/modules/event/config";
import {
  type CheckIn,
  type CheckInDraft,
  CheckInRefused,
  LINE_MAX,
  lineProblem,
  MOODS,
  WORK,
} from "./checkIn";
import { useReady } from "@/modules/ui/useReady";
import styles from "./CheckInForm.module.css";
import { WindCrown, type Winder } from "./WindCrown";

type Phase =
  { is: "writing" } | { is: "sending" } | { is: "sent" } | { is: "failed"; message: string };
const EMPTY: CheckInDraft = { work: "code", line: "", mood: "on_track" };

/** A draft lives on this device until the server has it. Private browsing may refuse storage; the form still works. */
const drafts = {
  read(key: string): CheckInDraft | null {
    try {
      return { ...EMPTY, ...JSON.parse(localStorage.getItem(key) ?? "null") };
    } catch {
      return null;
    }
  },
  write(key: string, draft: CheckInDraft) {
    try {
      localStorage.setItem(key, JSON.stringify(draft));
    } catch {}
  },
  clear(key: string) {
    try {
      localStorage.removeItem(key);
    } catch {}
  },
};

export function CheckInForm({
  day,
  saved: first,
  draftKey,
  send,
}: {
  day: Day;
  saved?: CheckIn;
  draftKey: string;
  send: (draft: CheckInDraft) => Promise<CheckIn>;
}) {
  const [draft, setDraft] = useState<CheckInDraft>(first ?? EMPTY);
  const [saved, setSaved] = useState(first);
  const [phase, setPhase] = useState<Phase>({ is: first ? "sent" : "writing" });
  const [hint, setHint] = useState("");
  const winder = useRef<Winder>(null);
  const form = useRef<HTMLFormElement>(null);
  const line = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);
  const ready = useReady();
  const changed =
    !saved ||
    saved.work !== draft.work ||
    saved.line !== draft.line.trim() ||
    saved.mood !== draft.mood;

  useEffect(() => {
    if (first) return;
    const early = Object.fromEntries(new FormData(form.current!)) as unknown as CheckInDraft; // filled in before this code had loaded; React would wipe it
    queueMicrotask(() => {
      const kept = early.line ? early : drafts.read(draftKey);
      if (kept) {
        setDraft(kept);
        drafts.write(draftKey, kept);
      }
    });
  }, [draftKey, first]);

  const edit = (part: Partial<CheckInDraft>) => {
    const next = { ...draft, ...part };
    setDraft(next);
    setHint("");
    drafts.write(draftKey, next);
    if (phase.is === "sent") setPhase({ is: "writing" });
  };
  const filled = () => {
    const problem = lineProblem(draft.line);
    if (problem) {
      setHint(problem);
      line.current?.focus();
    }
    return !problem;
  };
  const submit = async () => {
    if (inFlight.current || !filled()) return;
    inFlight.current = true;
    setPhase({ is: "sending" });
    try {
      const done = await send({ ...draft, line: draft.line.trim() });
      setSaved(done);
      setPhase({ is: "sent" });
      drafts.clear(draftKey);
    } catch (e) {
      setPhase({
        is: "failed",
        message:
          e instanceof CheckInRefused
            ? e.message
            : "Not sent yet. Your line is kept on this device. Check your connection and try again.",
      });
    } finally {
      inFlight.current = false;
    }
  };
  const wind = () => {
    if (filled()) winder.current?.windFully();
  };

  return (
    <form
      ref={form}
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        if (saved || phase.is === "failed") submit();
        else wind();
      }}
      noValidate
    >
      <div className={styles.fields}>
        <Choice
          legend="What did you work on?"
          name="work"
          options={WORK}
          value={draft.work}
          onChange={(work) => edit({ work })}
        />
        <label className={styles.line}>
          <span>One line about it</span>
          <input
            ref={line}
            name="line"
            type="text"
            value={draft.line}
            maxLength={LINE_MAX}
            autoComplete="off"
            enterKeyHint="done"
            placeholder="Built the login page"
            aria-invalid={!!hint}
            aria-describedby="line-hint"
            onChange={(e) => edit({ line: e.target.value })}
          />
          <small id="line-hint" data-problem={!!hint}>
            {hint || `${LINE_MAX - draft.line.length} characters left`}
          </small>
        </label>
        <Choice
          legend="How is it going?"
          name="mood"
          options={MOODS}
          value={draft.mood}
          onChange={(mood) => edit({ mood })}
        />
        {draft.mood === "stuck" && (
          <p className="muted">A mentor will see your line and get in touch.</p>
        )}
      </div>
      <div className={styles.wind}>
        <WindCrown ref={winder} wound={!!first} allowed={filled} onFull={submit} />
        {!saved && phase.is === "writing" && (
          <>
            <p>Swipe right on the crown until the watch is wound.</p>
            <button className="button" data-kind="primary" disabled={!ready}>
              Wind it for me
            </button>
          </>
        )}
        {saved && changed && phase.is !== "sending" && phase.is !== "failed" && (
          <button className="button" data-kind="primary" disabled={!ready}>
            Save change
          </button>
        )}
        {phase.is === "failed" && (
          <button className="button" data-kind="primary">
            Try again
          </button>
        )}
        <p role="status" className={styles.status} data-phase={phase.is}>
          {phase.is === "sending" && "Sending"}
          {phase.is === "failed" && phase.message}
          {phase.is === "sent" &&
            saved &&
            `Day ${day} is wound.${saved.late ? " Marked late." : ""}${saved.mood === "stuck" ? " A mentor has been told." : ""}`}
        </p>
      </div>
    </form>
  );
}

function Choice<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="choice">
      <legend>{legend}</legend>
      {options.map(([key, label]) => (
        <label key={key}>
          <input
            type="radio"
            name={name}
            value={key}
            checked={value === key}
            onChange={() => onChange(key)}
          />
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
