"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Refused } from "@/lib/refused";
import { browserClient } from "@/lib/supabase/browser";
import { codeFrom, isCode, showCode, teamId } from "@/modules/teams/code";
import { Password } from "@/modules/ui/Password";
import { useTask } from "@/modules/ui/useTask";
import { AlreadyIn } from "./AlreadyIn";
import { addressOf, type FoundTeam, openTeam, signIn, takePlace } from "./enter";
import { lastTeam } from "./lastTeam";
import styles from "./SignIn.module.css";

/** Team code, then your name, then your password. The first time, the password is one you choose. */
export function SignIn() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    browserClient()
      .auth.getSession()
      .then(({ data }) => setSignedIn(!!data.session));
  }, []);
  return (
    <>
      {signedIn && <AlreadyIn to="/me" go="Open my team page" />}
      <FindTeam />
    </>
  );
}

function FindTeam() {
  const [team, setTeam] = useState<(FoundTeam & { code: string }) | null>(null);
  const [who, setWho] = useState<string | null>(null);
  const { busy, problem, run } = useTask();
  const typed = useRef<HTMLInputElement>(null);

  const find = useCallback(
    (text: string) =>
      run(async () => {
        const code = codeFrom(text);
        if (!isCode(code))
          throw new Refused("A team code has 8 letters and numbers, like K7QM-4TXP.");
        const found = await openTeam(code);
        lastTeam.keep(code);
        setTeam({ ...found, code });
        setWho(null);
      }),
    [run],
  );

  useEffect(() => {
    const take = (otherwise: string | null | undefined) => {
      const code = codeFrom(location.hash) || otherwise;
      if (location.hash) history.replaceState(null, "", location.pathname); // so that a photo of the screen does not show the code
      if (code) queueMicrotask(() => find(code));
    };
    take(typed.current?.value || lastTeam.read()); // a link from an organiser, or the team this device opened last
    const linkOpened = () => take(null); // a link pasted while this page is already open
    addEventListener("hashchange", linkOpened);
    return () => removeEventListener("hashchange", linkOpened);
  }, [find]);

  if (!team)
    return (
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          find(typed.current!.value);
        }}
      >
        <label className="field">
          <span>Team code</span>
          <input
            ref={typed}
            name="code"
            className={styles.code}
            required
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="K7QM-4TXP"
            aria-describedby="code-problem"
          />
        </label>
        <button className="button" data-kind="primary" disabled={busy}>
          {busy ? "Opening" : "Find my team"}
        </button>
        <p id="code-problem" role="status" className={styles.problem}>
          {problem}
        </p>
      </form>
    );

  const me = team.members.find((m) => m.id === who);
  const enter = (password: string) =>
    run(async (say) => {
      if (!me) return;
      if (codeFrom(password) === team.code)
        throw new Refused(
          "Your whole team knows the team code. Choose a password that only you know.",
        );
      if (me.joined) await signIn(addressOf(me.id), password, "That password is not right.", say);
      else await takePlace(team.code, me.id, password, say);
      location.assign(me.joined ? "/me" : "/me#card"); // a full load starts the new session cleanly
      await new Promise(() => {}); // the button stays busy until the new page is here
    });
  return (
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        enter(String(new FormData(e.currentTarget).get("password")));
      }}
    >
      <div className={styles.team}>
        <p className={styles.id}>{teamId(team.number)}</p>
        <h2>{team.name}</h2>
        <p className="muted">{team.track}</p>
      </div>
      <fieldset className={`choice ${styles.names}`}>
        <legend>Who are you?</legend>
        {team.members.map((m) => (
          <label key={m.id}>
            <input
              type="radio"
              name="who"
              value={m.id}
              checked={m.id === who}
              onChange={() => setWho(m.id)}
            />
            <span>
              {m.name}
              {!m.joined && <small>New here</small>}
            </span>
          </label>
        ))}
      </fieldset>
      {me && (
        <div key={me.id} className={styles.enter}>
          <input
            type="text"
            name="username"
            autoComplete="username"
            value={`${me.name}, ${team.name}`}
            readOnly
            hidden
          />
          <Password
            label={me.joined ? "Your password" : "Choose a password"}
            isNew={!me.joined}
            min={me.joined ? undefined : 8}
            hint={
              me.joined
                ? undefined
                : "At least 8 characters. Only you should know it, so your check-ins stay yours."
            }
          />
          <button className="button" data-kind="primary" disabled={busy}>
            {busy ? "Opening" : me.joined ? "Sign in" : "Take my place"}
          </button>
        </div>
      )}
      <p role="status" className={styles.problem}>
        {problem}
      </p>
      <p className="muted">
        {me?.joined &&
          "Forgot your password? Ask an organiser to free your place, then choose a new one. "}
        <button
          type="button"
          className="link"
          onClick={() => {
            lastTeam.forget();
            setTeam(null);
          }}
        >
          Use a code other than {showCode(team.code)}
        </button>
      </p>
    </form>
  );
}
