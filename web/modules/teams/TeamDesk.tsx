import Link from "next/link";
import { AnnouncementText } from "@/modules/announcements/Announcements";
import { dayNote, dayText, timeText } from "@/modules/event/clock";
import { DAYS, EVENT } from "@/modules/event/config";
import { Countdown } from "@/modules/event/Countdown";
import { AskMentor } from "@/modules/mentoring/AskMentor";
import { HandedIn } from "@/modules/submissions/HandedIn";
import { REQUIRED } from "@/modules/submissions/project";
import { StudentProject } from "@/modules/submissions/StudentProject";
import { OpenAgain } from "@/modules/session/SignOut";
import { TRACKS } from "@/modules/tracks/tracks";
import { teamId } from "./code";
import { DayCheckIn } from "./DayCheckIn";
import { DayMark } from "./DayMark";
import { cardPeople, type Desk, type DeskTeam, markOf } from "./desk";
import { MyCard } from "./MyCard";
import { TeamCode } from "./TeamCode";
import styles from "./TeamDesk.module.css";

type Props = { desk: Desk & { readAt: number }; children: React.ReactNode };

/** Everything one team needs from the first day to the last, on one page. */
export function TeamDesk({ desk, children }: Props) {
  const { team, days, startsAt, deadlineAt, readAt } = desk;
  const mine = team?.members.findIndex((m) => m.me) ?? -1;
  if (!team || mine < 0) return <NoPlace />;

  const me = team.members[mine];
  const times = { start: new Date(startsAt), deadline: new Date(deadlineAt) };
  const early = team.projectState === "early";
  const today = (
    <section id="today" key="today">
      <DayCheckIn
        member={me.id}
        days={days}
        notes={DAYS.map((d) => dayNote(d, days[d - 1], times))}
        mine={me.checkIns}
      />
    </section>
  );
  const card = (
    <section id="card" key="card" className={styles.card} aria-labelledby="card-title">
      <MyCard team={cardPeople(team)} index={mine} />
    </section>
  );
  return (
    <div className={styles.page}>
      <header className={styles.title}>
        <p className={styles.id}>{teamId(team.number)}</p>
        <h1>{team.name}</h1>
        <p className={styles.track}>
          <Link href={`/tracks#${TRACKS.find((t) => t.name === team.track)?.id}`}>
            {team.track}
          </Link>
        </p>
        <TeamCode
          code={team.code}
          team={team.name}
          waiting={team.members.filter((m) => !m.joined).length}
        />
        <p className={styles.clock}>
          {team.projectState === "closed" ? (
            <strong>The hackathon is over</strong>
          ) : (
            <>
              <strong>
                <Countdown to={early ? startsAt : deadlineAt} readAt={readAt} />
              </strong>{" "}
              {early
                ? "until it starts"
                : `left, until ${dayText(times.deadline)}, ${timeText(times.deadline)}`}
            </>
          )}
        </p>
      </header>
      {children}
      {early ? card : today}
      <section id="problem" className={styles.problem} aria-labelledby="problem-title">
        <h2 id="problem-title">Your problem</h2>
        {early ? (
          <p>
            The problem for {team.track} appears here at {timeText(times.start)} on{" "}
            {dayText(times.start)}, for every team at the same moment.
          </p>
        ) : team.brief ? (
          <AnnouncementText body={team.brief} />
        ) : (
          <p>
            Your track is open: find a real problem in {team.track} that your team cares about, and
            describe it in your project below.
          </p>
        )}
      </section>
      <section id="project" aria-labelledby="project-title" className={styles.part}>
        <h2 id="project-title">Your project</h2>
        <ProjectPart team={team} deadlineAt={deadlineAt} />
      </section>
      <section id="help" aria-labelledby="help-title" className={styles.part}>
        <h2 id="help-title">Help from a mentor</h2>
        <AskMentor requests={team.help} mentor={team.mentor} now={readAt} />
      </section>
      <Members team={team} days={days} />
      {early ? today : card}
      <Scoring />
    </div>
  );
}

function ProjectPart({ team, deadlineAt }: { team: DeskTeam; deadlineAt: string }) {
  if (team.projectState === "open")
    return (
      <StudentProject
        team={team.id}
        project={team.project}
        submission={team.submission}
        closes={deadlineAt}
      />
    );
  if (team.projectState === "early")
    return (
      <>
        <p>
          You will fill this in here once the hackathon starts. Have these ready by the deadline:
        </p>
        <ul className={styles.ready}>
          {REQUIRED.map(({ key, label, hint }) => (
            <li key={key}>
              <strong>{label}</strong> <span className="muted">{hint}</span>
            </li>
          ))}
        </ul>
      </>
    );
  return team.submission ? (
    <>
      <p>This is what the judges see.</p>
      <HandedIn submission={team.submission} />
    </>
  ) : (
    <p>
      Nothing was handed in before the deadline. If something went wrong, write to{" "}
      <a href={`mailto:${EVENT.contact.email}`}>{EVENT.contact.email}</a> now.
    </p>
  );
}

function Members({ team, days }: { team: DeskTeam; days: Desk["days"] }) {
  return (
    <section id="team" aria-labelledby="team-title">
      <h2 id="team-title">Your team</h2>
      <ul className={styles.members}>
        {team.members.map((m) => {
          const latest = m.checkIns.findLast((c) => c.line);
          return (
            <li key={m.id}>
              <div>
                <h3>
                  {m.name}
                  {m.me && <span className="muted"> (you)</span>}
                </h3>
                <p className="muted">
                  {m.section}
                  {!m.joined && ", not here yet"}
                </p>
              </div>
              <dl>
                {DAYS.map((d) => (
                  <div key={d}>
                    <dt>Day {d}</dt>
                    <dd>
                      <DayMark mark={markOf(m.checkIns, d, days[d - 1])} />
                    </dd>
                  </div>
                ))}
              </dl>
              {latest && (
                <p className={styles.latest}>
                  {latest.line}
                  {latest.mood === "stuck" && <strong> Stuck</strong>}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Scoring() {
  return (
    <section aria-labelledby="scoring-title" className={styles.part}>
      <h2 id="scoring-title">How you are scored</h2>
      <dl className={styles.scores}>
        {EVENT.scoring.map((s) => (
          <div key={s.name}>
            <dt>{s.name}</dt>
            <dd>{s.points}</dd>
          </div>
        ))}
      </dl>
      <p>
        <Link href="/rules">Read the full rules</Link>
      </p>
    </section>
  );
}

/** Someone is signed in, but their place has been freed or their team removed. */
function NoPlace() {
  return (
    <div className={styles.page}>
      <header className={styles.title}>
        <h1>Your place has changed</h1>
      </header>
      <p>
        An organiser has reset your sign-in or changed your team. Open your team again, choose your
        name and set a new password.
      </p>
      <p>
        <OpenAgain />
      </p>
      <p className="muted">
        If that does not work, write to{" "}
        <a href={`mailto:${EVENT.contact.email}`}>{EVENT.contact.email}</a>.
      </p>
    </div>
  );
}
