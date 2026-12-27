"use client";

import { useCallback, useMemo, useState } from "react";
import { Refused } from "@/lib/refused";
import { dayText, timeText } from "@/modules/event/clock";
import { organiserActions } from "@/modules/submissions/actions";
import { HandedIn } from "@/modules/submissions/HandedIn";
import { isDone, REQUIRED } from "@/modules/submissions/project";
import { ProjectForm } from "@/modules/submissions/ProjectForm";
import { teamId } from "@/modules/teams/code";
import { useLive } from "@/modules/ui/useLive";
import { useTask } from "@/modules/ui/useTask";
import { giveTime, loadDesk, TEAM_TABLES } from "./actions";
import styles from "./Admin.module.css";
import {
  type AdminDesk,
  type AdminTeam,
  finds,
  fromIndiaField,
  projectRows,
  projectText,
  toIndiaField,
} from "./attendance";
import { saveCsv } from "./saveCsv";

const VIEWS = {
  all: ["All", () => true],
  in: ["Handed in", (t) => t.submissions.length > 0],
  started: ["In progress", (t) => !t.submissions.length && !!t.project],
  none: ["Not started", (t) => !t.submissions.length && !t.project],
} as const satisfies Record<string, readonly [string, (t: AdminTeam) => boolean]>;
type View = keyof typeof VIEWS;

export function ProjectsDesk({ first }: { first: AdminDesk }) {
  const [desk, setDesk] = useState(first);
  const [search, setSearch] = useState("");
  const [view, setView] = useState<View>("all");
  const [openTeam, setOpenTeam] = useState<string | null>(null);
  const reload = useCallback(async () => setDesk(await loadDesk()), []);
  const live = useLive(reload, TEAM_TABLES);
  const found = desk.teams.filter((t) => finds(t, search));
  const shown = found.filter(VIEWS[view][1]);
  const handed = desk.teams.filter(VIEWS.in[1]).length;
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div>
          <h1>Projects</h1>
          <p>
            <strong>
              {handed} of {desk.teams.length}
            </strong>{" "}
            teams have handed in. The deadline is {when(desk.deadlineAt)}.{" "}
            <span className="muted">{live ? "Updates by itself." : "Checked every minute."}</span>
          </p>
        </div>
        <button
          type="button"
          className="button"
          onClick={() => saveCsv("web-works-projects", projectRows(desk))}
        >
          Download projects
        </button>
      </header>
      <div className={styles.tools}>
        <label className="field">
          <span>Search</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Team, project, student or track"
          />
        </label>
        <fieldset className="choice">
          <legend>Show</legend>
          {(Object.keys(VIEWS) as View[]).map((v) => (
            <label key={v}>
              <input type="radio" name="view" checked={v === view} onChange={() => setView(v)} />
              <span>
                {VIEWS[v][0]} {found.filter(VIEWS[v][1]).length}
              </span>
            </label>
          ))}
        </fieldset>
      </div>
      <ul className={styles.teams}>
        {shown.map((t) => {
          const open = t.id === openTeam;
          const project = t.submissions[0]?.project ?? t.project;
          return (
            <li key={t.id}>
              <div className={styles.projectRow}>
                <button
                  type="button"
                  className={styles.name}
                  aria-expanded={open}
                  onClick={() => setOpenTeam(open ? null : t.id)}
                >
                  <strong>{project?.name || t.name}</strong>
                  <span className="muted">
                    {teamId(t.number)} {project?.name ? `${t.name}, ` : ""}
                    {t.track}
                  </span>
                </button>
                <div className={styles.parts}>
                  <span className={styles.bar} aria-hidden="true">
                    {REQUIRED.map(({ key }) => (
                      <i key={key} data-done={!!project && isDone(project, key)} />
                    ))}
                  </span>
                  <span data-in={t.submissions.length > 0}>{projectText(t)}</span>
                </div>
                <div className={styles.remind}>
                  {project?.live_url && (
                    <a
                      href={project.live_url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open the live site of ${t.name}`}
                    >
                      Live site
                    </a>
                  )}
                </div>
              </div>
              {open && <Project team={t} common={desk.deadlineAt} reload={reload} />}
            </li>
          );
        })}
      </ul>
      {!shown.length && (
        <p role="status" className="muted">
          {desk.teams.length ? "No team matches." : "No teams yet."}
        </p>
      )}
    </div>
  );
}
const when = (iso: string) => `${dayText(new Date(iso))}, ${timeText(new Date(iso))}`;

function Project({
  team,
  common,
  reload,
}: {
  team: AdminTeam;
  common: string;
  reload: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const actions = useMemo(() => organiserActions(team.id), [team.id]);
  const [latest, ...older] = team.submissions;
  return (
    <div className={styles.details}>
      {latest ? <HandedIn submission={latest} /> : <p>{team.name} has not handed in yet.</p>}
      {older.length > 0 && (
        <details className={styles.more}>
          <summary>Earlier versions</summary>
          {older.map((s) => (
            <HandedIn key={s.version} submission={s} />
          ))}
        </details>
      )}
      <MoreTime team={team} common={common} reload={reload} />
      {editing ? (
        <ProjectForm
          team={team.id}
          project={team.project}
          submission={latest ?? null}
          actions={actions}
          closes={team.deadlineAt ?? common}
          onHandedIn={reload}
        />
      ) : (
        <div className={styles.actions}>
          <button type="button" className={styles.link} onClick={() => setEditing(true)}>
            Fill in or hand in for this team
          </button>
        </div>
      )}
    </div>
  );
}

function MoreTime({
  team,
  common,
  reload,
}: {
  team: AdminTeam;
  common: string;
  reload: () => Promise<void>;
}) {
  const [asking, setAsking] = useState(false);
  const { busy, problem, run } = useTask();
  const give = (form: FormData) =>
    run(async () => {
      const until = fromIndiaField(String(form.get("until")));
      if (until <= new Date().toISOString())
        throw new Refused("Choose a time that is still to come.");
      await giveTime(team.id, until, String(form.get("reason")));
      await reload();
      setAsking(false);
    });
  return (
    <div className={styles.panel}>
      <p>
        {team.deadlineAt ? (
          <>
            <strong>More time until {when(team.deadlineAt)}</strong>{" "}
            <span className="muted">{team.deadlineReason}</span>
          </>
        ) : (
          `Deadline ${when(common)}, the same as everyone.`
        )}
      </p>
      {asking ? (
        <form
          className={styles.actions}
          onSubmit={(e) => {
            e.preventDefault();
            give(new FormData(e.currentTarget));
          }}
        >
          <label className="field">
            <span>New deadline for this team</span>
            <input
              type="datetime-local"
              name="until"
              required
              defaultValue={toIndiaField(team.deadlineAt ?? common)}
            />
          </label>
          <label className="field">
            <span>Reason</span>
            <input
              name="reason"
              required
              minLength={3}
              maxLength={200}
              autoComplete="off"
              defaultValue={team.deadlineReason}
            />
          </label>
          <button className="button" data-kind="primary" disabled={busy}>
            Give more time
          </button>
          <button type="button" className="button" onClick={() => setAsking(false)}>
            Cancel
          </button>
        </form>
      ) : (
        <div className={styles.actions}>
          <button type="button" className={styles.link} onClick={() => setAsking(true)}>
            {team.deadlineAt ? "Change it" : "Give this team more time"}
          </button>
          {team.deadlineAt && (
            <button
              type="button"
              className={styles.link}
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await giveTime(team.id, null, "");
                  await reload();
                })
              }
            >
              Back to the common deadline
            </button>
          )}
        </div>
      )}
      {problem && (
        <p role="alert" className={styles.problem}>
          {problem}
        </p>
      )}
    </div>
  );
}
