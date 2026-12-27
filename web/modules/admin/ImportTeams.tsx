"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Refused } from "@/lib/refused";
import { teamsFromForm } from "@/modules/teams/form";
import { useTask } from "@/modules/ui/useTask";
import { importTeams, type ImportResult } from "./actions";
import styles from "./Admin.module.css";

/** Reads the sheet in this browser, shows what it found, and saves only when the admin agrees. */
export function ImportTeams() {
  const [sheet, setSheet] = useState<ReturnType<typeof teamsFromForm> | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const { busy, problem, run } = useTask();
  const picker = useRef<HTMLInputElement>(null);
  const show = useCallback(
    (text: () => Promise<string>) =>
      run(async () => {
        setSheet(null);
        setResult(null);
        try {
          setSheet(teamsFromForm(await text()));
        } catch (e) {
          throw new Refused(e instanceof Error ? e.message : "This file could not be read.");
        }
      }),
    [run],
  );
  const read = useCallback(() => {
    const file = picker.current?.files?.[0];
    if (!file) return;
    show(() => file.text());
    picker.current!.value = ""; // cleared so that the same file can be chosen again
  }, [show]);
  useEffect(() => {
    queueMicrotask(read);
  }, [read]); // a file chosen before this code had loaded
  const students = sheet?.teams.reduce((n, t) => n + t.members.length, 0);
  return (
    <div className={styles.page}>
      <h1>Add teams</h1>
      <p>
        Every team gets a team ID, a team code and its own page. Teams already added stay as they
        are, so you can do this again after new registrations.
      </p>
      <ol className={styles.steps}>
        <li>Open the registration form&apos;s responses in Google Sheets.</li>
        <li>
          Select everything (Ctrl or Command with A), copy it, and paste it below. Or choose File,
          Download, Comma-separated values, and choose that file here.
        </li>
        <li>Look through what was found, then add the teams.</li>
      </ol>
      <div className={styles.actions}>
        <label className="field">
          <span>Paste the sheet</span>
          <textarea
            rows={2}
            value=""
            readOnly={false}
            onChange={() => {}}
            onPaste={(e) => {
              e.preventDefault();
              const text = e.clipboardData.getData("text/plain");
              show(async () => text);
            }}
            placeholder="Click here, then paste"
          />
        </label>
        <label className={styles.file}>
          <span className="button">Choose a file</span>
          <input ref={picker} type="file" accept=".csv,.tsv,text/csv" onChange={read} />
        </label>
      </div>
      {problem && (
        <p role="alert" className={styles.problem}>
          {problem}
        </p>
      )}
      {sheet && !result && (
        <>
          <h2>
            {sheet.teams.length} teams, {students} students
          </h2>
          {!!sheet.problems.length && (
            <Notes
              title="Look at these rows"
              notes={sheet.problems.map((p) => ({
                who: `Row ${p.row}${p.team ? `, ${p.team}` : ""}`,
                message: p.message,
              }))}
            />
          )}
          <ul className={styles.preview}>
            {sheet.teams.map((t) => (
              <li key={t.members[0].email}>
                <strong>{t.name}</strong> <span className="muted">{t.track}</span>
                <br />
                {t.members.map((m) => m.name).join(", ")}
              </li>
            ))}
          </ul>
          {!!sheet.teams.length && (
            <button
              type="button"
              className="button"
              data-kind="primary"
              disabled={busy}
              onClick={() => run(async () => setResult(await importTeams(sheet.teams)))}
            >
              {busy ? "Adding" : "Add these teams"}
            </button>
          )}
        </>
      )}
      {result && (
        <div role="status" className={styles.result}>
          <h2>
            {result.added} added, {result.unchanged} already here
          </h2>
          {!!result.problems.length && (
            <Notes
              title="Not added"
              notes={result.problems.map((p) => ({ who: p.team, message: p.message }))}
            />
          )}
          <p>
            {result.added > 0 && "Each team is waiting for its code. "}
            <Link href="/">{result.added > 0 ? "Send the team codes" : "See all teams"}</Link>
          </p>
        </div>
      )}
    </div>
  );
}

function Notes({ title, notes }: { title: string; notes: { who: string; message: string }[] }) {
  return (
    <section className={styles.notes}>
      <h3>{title}</h3>
      <ul>
        {notes.map(({ who, message }, i) => (
          <li key={i}>
            <strong>{who}</strong>: {message}
          </li>
        ))}
      </ul>
    </section>
  );
}
