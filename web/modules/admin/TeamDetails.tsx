"use client";

import { useState } from "react";
import type { CheckInState } from "@/modules/event/clock";
import { type Day, DAYS, EVENT, type TrackName } from "@/modules/event/config";
import { DayMark } from "@/modules/teams/DayMark";
import { markOf } from "@/modules/teams/desk";
import { useTask } from "@/modules/ui/useTask";
import {
  addMember,
  correctMember,
  correctTeam,
  excuse,
  type MemberDraft,
  removeTeam,
  resetSignIn,
} from "./actions";
import styles from "./Admin.module.css";
import type { AdminMember, AdminTeam } from "./attendance";
import { CodePanel } from "./SendCode";

type Reload = () => Promise<void>;

export function TeamDetails({
  team,
  days,
  day,
  reload,
}: {
  team: AdminTeam;
  days: CheckInState[];
  day: Day;
  reload: Reload;
}) {
  const [asking, setAsking] = useState<"add" | "edit" | "remove" | null>(null);
  const { busy, problem, run } = useTask();
  const free = [0, 1, 2, 3].find((p) => !team.members.some((m) => m.position === p));
  return (
    <div className={styles.details}>
      <p>
        {team.phone ? (
          <a href={`tel:${team.phone.replace(/[^\d+]/g, "")}`}>{team.phone}</a>
        ) : (
          "No phone number"
        )}
        {team.wantsMentor && ", wants a mentor"}
        {team.query && <>. They asked: {team.query}</>}
      </p>
      <CodePanel team={team} reload={reload} />
      <ul className={styles.members}>
        {team.members.map((m) => (
          <Member key={m.id} member={m} days={days} day={day} reload={reload} />
        ))}
      </ul>
      {asking === "add" && free !== undefined && (
        <MemberForm
          label="Add student"
          onCancel={() => setAsking(null)}
          save={async (draft) => {
            await addMember(team.id, free, draft);
            await reload();
            setAsking(null);
          }}
        />
      )}
      {asking === "edit" && (
        <TeamForm
          team={team}
          onCancel={() => setAsking(null)}
          onSaved={async () => {
            await reload();
            setAsking(null);
          }}
        />
      )}
      {asking === "remove" && (
        <div className={styles.actions} role="group" aria-label="Remove this team">
          <p>
            Remove {team.name}, its students, their check-ins and their project? This cannot be
            undone.
          </p>
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await removeTeam(team.id);
                await reload();
              })
            }
          >
            Remove {team.name}
          </button>
          <button type="button" className="button" onClick={() => setAsking(null)}>
            Keep it
          </button>
          <p role="status" className={styles.problem}>
            {problem}
          </p>
        </div>
      )}
      {!asking && (
        <div className={styles.actions}>
          {team.members.length < EVENT.team.max && (
            <button type="button" className={styles.link} onClick={() => setAsking("add")}>
              Add a student
            </button>
          )}
          <button type="button" className={styles.link} onClick={() => setAsking("edit")}>
            Correct the team
          </button>
          <button type="button" className={styles.link} onClick={() => setAsking("remove")}>
            Remove this team
          </button>
        </div>
      )}
    </div>
  );
}

function Member({
  member: m,
  days,
  day,
  reload,
}: {
  member: AdminMember;
  days: CheckInState[];
  day: Day;
  reload: Reload;
}) {
  const [asking, setAsking] = useState<"edit" | "excuse" | "reset" | null>(null);
  const { busy, problem, run } = useTask();
  const today = m.checkIns.find((c) => c.day === day);
  const done = async () => {
    await reload();
    setAsking(null);
  };
  return (
    <li>
      <div className={styles.member}>
        <div>
          <h3>{m.name}</h3>
          <p className="muted">
            {m.email}
            <br />
            {m.section}
            {m.joined ? "" : ", not joined yet"}
          </p>
        </div>
        <dl>
          {DAYS.map((d) => {
            const c = m.checkIns.find((x) => x.day === d);
            return (
              <div key={d}>
                <dt>Day {d}</dt>
                <dd>
                  <DayMark mark={markOf(m.checkIns, d, days[d - 1])} />
                  {c && (
                    <span>
                      {c.excused ? c.reason : c.line}
                      {c.mood === "stuck" && <strong> Stuck</strong>}
                    </span>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      </div>
      {asking === "edit" ? (
        <MemberForm
          label="Save"
          member={m}
          onCancel={() => setAsking(null)}
          save={async (draft) => {
            await correctMember(m.id, draft);
            await done();
          }}
        />
      ) : asking === "excuse" ? (
        <form
          className={styles.actions}
          onSubmit={(e) => {
            e.preventDefault();
            const reason = String(new FormData(e.currentTarget).get("reason"));
            run(async () => {
              await excuse(m.id, day, reason);
              await done();
            });
          }}
        >
          <label className="field">
            <span>
              Why is {m.name} excused for Day {day}?
            </span>
            <input name="reason" autoFocus autoComplete="off" maxLength={200} />
          </label>
          <button className="button" data-kind="primary" disabled={busy}>
            Excuse
          </button>
          <button type="button" className="button" onClick={() => setAsking(null)}>
            Cancel
          </button>
        </form>
      ) : asking === "reset" ? (
        <div className={styles.actions} role="group" aria-label={`Reset the sign-in of ${m.name}`}>
          <p>
            {m.name} is signed out, opens the team page with the team code again, and chooses a new
            password. Check-ins stay.
          </p>
          <button
            type="button"
            className="button"
            data-kind="primary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await resetSignIn(m.id);
                await done();
              })
            }
          >
            Reset sign-in
          </button>
          <button type="button" className="button" onClick={() => setAsking(null)}>
            Cancel
          </button>
        </div>
      ) : (
        <div className={styles.actions}>
          <button type="button" className={styles.link} onClick={() => setAsking("edit")}>
            Correct details
          </button>
          {!today?.excused && (
            <button type="button" className={styles.link} onClick={() => setAsking("excuse")}>
              Excuse for Day {day}
            </button>
          )}
          {m.joined && (
            <button type="button" className={styles.link} onClick={() => setAsking("reset")}>
              Forgot password, or wrong person
            </button>
          )}
        </div>
      )}
      {problem && (
        <p role="alert" className={styles.problem}>
          {problem}
        </p>
      )}
    </li>
  );
}

function MemberForm({
  member,
  label,
  save,
  onCancel,
}: {
  member?: AdminMember;
  label: string;
  save: (draft: MemberDraft) => Promise<void>;
  onCancel: () => void;
}) {
  const { busy, problem, run } = useTask();
  const submit = (form: FormData) =>
    run(() =>
      save({
        name: String(form.get("name")),
        email: String(form.get("email")),
        section: String(form.get("section")),
      }),
    );
  return (
    <form
      className={styles.actions}
      onSubmit={(e) => {
        e.preventDefault();
        submit(new FormData(e.currentTarget));
      }}
    >
      <label className="field">
        <span>Name</span>
        <input name="name" required maxLength={80} defaultValue={member?.name} autoFocus />
      </label>
      <label className="field">
        <span>Email</span>
        <input name="email" type="email" required defaultValue={member?.email} />
      </label>
      <label className="field">
        <span>Year and section</span>
        <input name="section" defaultValue={member?.section} />
      </label>
      <button className="button" data-kind="primary" disabled={busy}>
        {label}
      </button>
      <button type="button" className="button" onClick={onCancel}>
        Cancel
      </button>
      <p role="status" className={styles.problem}>
        {problem}
      </p>
    </form>
  );
}

function TeamForm({
  team,
  onSaved,
  onCancel,
}: {
  team: AdminTeam;
  onSaved: () => Promise<void>;
  onCancel: () => void;
}) {
  const { busy, problem, run } = useTask();
  const submit = (form: FormData) =>
    run(async () => {
      await correctTeam(team.id, {
        name: String(form.get("name")),
        track: String(form.get("track")) as TrackName,
        phone: String(form.get("phone")),
      });
      await onSaved();
    });
  return (
    <form
      className={styles.actions}
      onSubmit={(e) => {
        e.preventDefault();
        submit(new FormData(e.currentTarget));
      }}
    >
      <label className="field">
        <span>Team name</span>
        <input name="name" required maxLength={80} defaultValue={team.name} autoFocus />
      </label>
      <label className="field">
        <span>Track</span>
        <select name="track" defaultValue={team.track}>
          {EVENT.tracks.map((t) => (
            <option key={t.name}>{t.name}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Leader&apos;s WhatsApp</span>
        <input name="phone" type="tel" maxLength={30} defaultValue={team.phone ?? ""} />
      </label>
      <button className="button" data-kind="primary" disabled={busy}>
        Save
      </button>
      <button type="button" className="button" onClick={onCancel}>
        Cancel
      </button>
      <p role="status" className={styles.problem}>
        {problem}
      </p>
    </form>
  );
}
