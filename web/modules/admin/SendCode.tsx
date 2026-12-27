"use client";

import { useState } from "react";
import { PUBLIC_SITE } from "@/lib/site";
import { dayText, timeText } from "@/modules/event/clock";
import { EVENT } from "@/modules/event/config";
import { invitation, showCode, teamId } from "@/modules/teams/code";
import { useTask } from "@/modules/ui/useTask";
import { codeSent, newTeamCode } from "./actions";
import styles from "./Admin.module.css";
import { type AdminTeam, whatsApp } from "./attendance";

type Props = { team: AdminTeam; reload: () => Promise<void> };
const messageFor = (team: AdminTeam) => invitation(team, EVENT.name, PUBLIC_SITE);

/** One press for the common case: WhatsApp with the message ready, or the message copied when the number cannot be used. */
export function SendCode({ team, reload }: Props) {
  const { busy, run } = useTask();
  const [copied, setCopied] = useState(false);
  const chat = whatsApp(team.phone, messageFor(team));
  const send = () =>
    run(async () => {
      if (chat) window.open(chat, "_blank", "noopener");
      else {
        await navigator.clipboard.writeText(messageFor(team));
        setCopied(true);
      }
      await codeSent(team.id);
      await reload();
    });
  return (
    <button
      type="button"
      className="button"
      data-kind="primary"
      disabled={busy}
      onClick={send}
      aria-label={`Send the code to ${team.name}`}
    >
      {copied ? "Copied" : "Send code"}
    </button>
  );
}

/** Every way to give a team its code. Opening one counts as sent, because WhatsApp and email do not report back. */
export function CodePanel({ team, reload }: Props) {
  const { busy, problem, run } = useTask();
  const [asking, setAsking] = useState(false);
  const [copied, setCopied] = useState(false);
  const text = messageFor(team);
  const chat = whatsApp(team.phone, text);
  const mail = `mailto:${team.members.map((m) => m.email).join(",")}?subject=${encodeURIComponent(`${teamId(team.number)}: your ${EVENT.name} team page`)}&body=${encodeURIComponent(text)}`;
  const sent = () =>
    run(async () => {
      await codeSent(team.id);
      await reload();
    });
  return (
    <div className={styles.panel}>
      <p>
        Team code <strong className={styles.code}>{showCode(team.code)}</strong>{" "}
        <span className="muted">
          {team.codeSentAt
            ? `sent ${dayText(new Date(team.codeSentAt))}, ${timeText(new Date(team.codeSentAt))}`
            : "not sent yet"}
        </span>
      </p>
      <div className={styles.actions}>
        {chat && (
          <a href={chat} target="_blank" rel="noreferrer" onClick={sent}>
            Send on WhatsApp
          </a>
        )}
        <a href={mail} onClick={sent}>
          Email the team
        </a>
        <button
          type="button"
          className={styles.link}
          disabled={busy}
          onClick={() =>
            run(async () => {
              await navigator.clipboard.writeText(text);
              setCopied(true);
              await codeSent(team.id);
              await reload();
            })
          }
        >
          {copied ? "Message copied" : "Copy the message"}
        </button>
        {asking ? (
          <span className={styles.actions} role="group" aria-label="Make a new code">
            <span>The old code stops working. Members who have joined stay signed in.</span>
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await newTeamCode(team.id);
                  await reload();
                  setAsking(false);
                  setCopied(false);
                })
              }
            >
              Make a new code
            </button>
            <button type="button" className="button" onClick={() => setAsking(false)}>
              Keep it
            </button>
          </span>
        ) : (
          <button type="button" className={styles.link} onClick={() => setAsking(true)}>
            Replace the code
          </button>
        )}
      </div>
      {problem && (
        <p role="alert" className={styles.problem}>
          {problem}
        </p>
      )}
    </div>
  );
}
