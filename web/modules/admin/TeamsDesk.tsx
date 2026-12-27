"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { PUBLIC_SITE } from "@/lib/site";
import { type Day, DAYS } from "@/modules/event/config";
import { teamId } from "@/modules/teams/code";
import { DayDial } from "@/modules/teams/DayMark";
import { accepts, MARK_LABEL, markOf } from "@/modules/teams/desk";
import { useLive } from "@/modules/ui/useLive";
import { loadDesk, TEAM_TABLES } from "./actions";
import styles from "./Admin.module.css";
import {
  type AdminDesk,
  type AdminTeam,
  attendanceRows,
  canRemind,
  codeRows,
  type Filter,
  FILTERS,
  finds,
  missingOn,
  passes,
  reminder,
  whatsApp,
} from "./attendance";
import { saveCsv } from "./saveCsv";
import { SendCode } from "./SendCode";
import { TeamDetails } from "./TeamDetails";

export function TeamsDesk({ first }: { first: AdminDesk }) {
  const [desk, setDesk] = useState(first);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [openTeam, setOpenTeam] = useState<string | null>(null);
  const [day, setDay] = useState<Day>(
    () => DAYS.findLast((d) => first.days[d - 1] !== "early") ?? 1,
  );
  const reload = useCallback(async () => setDesk(await loadDesk()), []);
  const live = useLive(reload, TEAM_TABLES);

  const { teams, days } = desk;
  const found = teams.filter((t) => finds(t, search));
  const shown = found.filter((t) => passes(t, filter, day));
  const students = teams.reduce((n, t) => n + t.members.length, 0);
  const missing = teams.reduce((n, t) => n + missingOn(t, day).length, 0);

  if (!teams.length)
    return (
      <div className={styles.page}>
        <h1>Teams</h1>
        <p>
          No teams yet. <Link href="/add">Add them from the registration sheet</Link>.
        </p>
      </div>
    );
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div>
          <h1>Teams</h1>
          <p>
            {days[day - 1] === "early" ? (
              `Day ${day} has not started.`
            ) : (
              <>
                <strong>
                  {students - missing} of {students}
                </strong>{" "}
                students have wound Day {day}.
              </>
            )}{" "}
            <span className="muted">{live ? "Updates by itself." : "Checked every minute."}</span>
          </p>
        </div>
        <div className={styles.actions}>
          <button
            type="button"
            className="button"
            onClick={() => saveCsv("web-works-attendance", attendanceRows(desk))}
          >
            Download attendance
          </button>
          <button
            type="button"
            className="button"
            onClick={() => saveCsv("web-works-team-codes", codeRows(desk, PUBLIC_SITE))}
          >
            Download team codes
          </button>
        </div>
      </header>
      <div className={styles.tools}>
        <label className="field">
          <span>Search</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Team ID, name, student or track"
          />
        </label>
        <fieldset className="choice">
          <legend>Day</legend>
          {DAYS.map((d) => (
            <label key={d}>
              <input type="radio" name="day" checked={d === day} onChange={() => setDay(d)} />
              <span>Day {d}</span>
            </label>
          ))}
        </fieldset>
        <fieldset className="choice">
          <legend>Show</legend>
          {(Object.keys(FILTERS) as Filter[]).map((f) => (
            <label key={f}>
              <input
                type="radio"
                name="filter"
                checked={f === filter}
                onChange={() => setFilter(f)}
              />
              <span>
                {FILTERS[f]} {found.filter((t) => passes(t, f, day)).length}
              </span>
            </label>
          ))}
        </fieldset>
      </div>
      <ul className={styles.teams}>
        {shown.map((t) => (
          <li key={t.id} data-open={t.id === openTeam}>
            <TeamRow
              team={t}
              desk={desk}
              day={day}
              open={t.id === openTeam}
              reload={reload}
              onToggle={() => setOpenTeam(t.id === openTeam ? null : t.id)}
            />
            {t.id === openTeam && <TeamDetails team={t} days={days} day={day} reload={reload} />}
          </li>
        ))}
      </ul>
      {!shown.length && (
        <p role="status">
          No team matches.{" "}
          <button
            type="button"
            className={styles.link}
            onClick={() => {
              setSearch("");
              setFilter("all");
            }}
          >
            Show all teams
          </button>
        </p>
      )}
    </div>
  );
}

function TeamRow({
  team,
  desk,
  day,
  open,
  reload,
  onToggle,
}: {
  team: AdminTeam;
  desk: AdminDesk;
  day: Day;
  open: boolean;
  reload: () => Promise<void>;
  onToggle: () => void;
}) {
  return (
    <div className={styles.row}>
      <button type="button" className={styles.name} aria-expanded={open} onClick={onToggle}>
        <strong>{team.name}</strong>
        <span className="muted">
          {teamId(team.number)} {team.track}
        </span>
      </button>
      <div className={styles.days}>
        {DAYS.map((d) => (
          <div key={d} data-now={d === day}>
            <span className="muted">Day {d}</span>
            <span className={styles.dials}>
              {team.members.map((m) => {
                const mark = markOf(m.checkIns, d, desk.days[d - 1]);
                const stuck = m.checkIns.some((c) => c.day === d && c.mood === "stuck");
                return (
                  <span key={m.id} data-stuck={stuck}>
                    <DayDial
                      mark={mark}
                      label={`${m.name}: ${MARK_LABEL[mark]}${stuck ? ", stuck" : ""}`}
                    />
                  </span>
                );
              })}
            </span>
          </div>
        ))}
      </div>
      <div className={styles.remind}>
        {passes(team, "unsent", day) ? (
          <SendCode team={team} reload={reload} />
        ) : (
          accepts(desk.days[day - 1]) &&
          canRemind(team, day, desk.days[day - 1]) && <Remind team={team} desk={desk} day={day} />
        )}
      </div>
    </div>
  );
}

/** Opens WhatsApp with the message ready to send, or copies the message when the number cannot be used. */
function Remind({ team, desk, day }: { team: AdminTeam; desk: AdminDesk; day: Day }) {
  const [copied, setCopied] = useState(false);
  const text = () => reminder(team, day, desk, PUBLIC_SITE);
  const remind = async () => {
    const link = whatsApp(team.phone, text());
    if (link) window.open(link, "_blank", "noopener");
    else {
      await navigator.clipboard.writeText(text());
      setCopied(true);
    }
  };
  return (
    <button type="button" className="button" onClick={remind} aria-label={`Remind ${team.name}`}>
      {copied ? "Copied" : "Remind"}
    </button>
  );
}
