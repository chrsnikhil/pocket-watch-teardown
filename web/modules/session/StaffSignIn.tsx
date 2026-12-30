"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Refused, refuser } from "@/lib/refused";
import { browserClient, patience } from "@/lib/supabase/browser";
import { Password } from "@/modules/ui/Password";
import { useTask } from "@/modules/ui/useTask";
import { AlreadyIn } from "./AlreadyIn";
import { signIn } from "./enter";
import styles from "./SignIn.module.css";

const WRONG = "That email or password is not right.";
const USED =
  "This invitation has been used, or a newer one has replaced it. Each one works once, for seven days.";
/** A full load starts the new session cleanly. The button stays busy until the new page is here. */
const into = async () => {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- see above
  location.assign("/");
  await new Promise(() => {});
};

interface Organiser {
  email: string;
  name: string;
  roles: string[];
}
/** The organiser signed in on this device, or null. A student's or a removed organiser's session does not count. */
async function whoIsIn(): Promise<Organiser | null> {
  const client = browserClient();
  if (!(await client.auth.getSession()).data.session) return null;
  const { data } = await client.rpc("who_am_i").abortSignal(patience());
  const me = data as unknown as Organiser | null;
  return me?.roles.length ? me : null;
}
/** Asks once, after the page has opened. Without an answer the page simply shows its form. */
function useWhoIsIn(): Organiser | null {
  const [me, setMe] = useState<Organiser | null>(null);
  useEffect(() => {
    whoIsIn().then(setMe, (e: unknown) => console.warn("Could not tell who is signed in", e));
  }, []);
  return me;
}

export function StaffSignIn() {
  const { busy, problem, run } = useTask();
  const me = useWhoIsIn();
  const enter = (form: FormData) =>
    run(async (say) => {
      await signIn(
        String(form.get("email")).trim().toLowerCase(),
        String(form.get("password")),
        WRONG,
        say,
      );
      if (!(await whoIsIn())) {
        await browserClient().auth.signOut({ scope: "local" });
        throw new Refused(WRONG);
      }
      await into();
    });
  return (
    <>
      {me && <AlreadyIn name={me.name || me.email} to="/" go="Open the desk" />}
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          enter(new FormData(e.currentTarget));
        }}
      >
        <label className="field">
          <span>Email</span>
          <input name="email" type="email" required autoComplete="username" autoCapitalize="none" />
        </label>
        <Password label="Password" />
        <button className="button" data-kind={me ? undefined : "primary"} disabled={busy}>
          {busy ? "Opening" : "Sign in"}
        </button>
        <p role="status" className={styles.problem}>
          {problem}
        </p>
      </form>
    </>
  );
}

interface Invitation extends Organiser {
  code: string;
  /** This person has an account already, so the invitation gives it a new password. */
  known: boolean;
}
const refuse = refuser({
  bad_code: USED,
  weak_password: "Use between 10 and 72 characters.",
});
const WORK: Record<string, string> = {
  admin: "an admin, who runs the event",
  mentor: "a mentor, who answers teams' questions",
  judge: "a judge, who reviews and scores the projects",
};
const inWords = new Intl.ListFormat("en-IN");

/** An invitation is looked at first, so an old link says so before anybody types a password. */
export function AcceptInvite() {
  const { busy, problem, run } = useTask();
  const me = useWhoIsIn();
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [tried, setTried] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const open = useCallback(
    (typed: string) =>
      run(async () => {
        const code = typed.trim();
        if (!code) return;
        setTried(true);
        const { data, error } = await browserClient()
          .rpc("open_invite", { p_code: code })
          .abortSignal(patience());
        refuse(error);
        setInvitation({ ...(data as unknown as Omit<Invitation, "code">), code });
      }),
    [run],
  );
  useEffect(() => {
    const take = () => {
      const sent = decodeURIComponent(location.hash.slice(1));
      if (!sent) return;
      history.replaceState(null, "", location.pathname); // so that a photo of the screen does not show the code
      if (field.current) field.current.value = sent;
      queueMicrotask(() => open(sent));
    };
    take();
    addEventListener("hashchange", take); // a link pasted while this page is already open
    return () => removeEventListener("hashchange", take);
  }, [open]);

  if (invitation) return <ChoosePassword invitation={invitation} />;
  return (
    <>
      {me && <AlreadyIn name={me.name || me.email} to="/" go="Open the desk" />}
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          open(field.current!.value);
        }}
      >
        <label className="field">
          <span>Invitation code</span>
          <input
            ref={field}
            className={styles.code}
            name="code"
            required
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="K7QM-4TXP-9ABC"
          />
        </label>
        <button className="button" data-kind={me || tried ? undefined : "primary"} disabled={busy}>
          {busy ? "Looking" : "Open the invitation"}
        </button>
        <p role="status" className={styles.problem}>
          {problem}
        </p>
        {tried && !busy && !me && (
          <p>
            Already chose a password with it? <Link href="/sign-in">Sign in</Link>. Otherwise ask an
            admin for a new invitation.
          </p>
        )}
      </form>
    </>
  );
}

function ChoosePassword({ invitation }: { invitation: Invitation }) {
  const { code, email, name, roles, known } = invitation;
  const { busy, problem, run } = useTask();
  const accept = (password: string) =>
    run(async () => {
      if (password.length < 10) throw new Refused("Use at least 10 characters.");
      const { error } = await browserClient()
        .rpc("accept_invite", { p_code: code, p_password: password })
        .abortSignal(patience());
      refuse(error);
      await signIn(email, password, WRONG);
      await into();
    });
  return (
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        accept(String(new FormData(e.currentTarget).get("password")));
      }}
    >
      <div className={styles.team}>
        <h2>Welcome{name && `, ${name}`}</h2>
        <p>
          {known
            ? "Choose a new password. The old one stops working, and your other devices are signed out."
            : `You are invited as ${inWords.format(roles.map((r) => WORK[r]))}.`}
        </p>
      </div>
      <label className="field">
        <span>You will sign in with</span>
        <input name="username" type="email" autoComplete="username" value={email} readOnly />
      </label>
      <Password
        label="Choose a password"
        isNew
        min={10}
        hint="At least 10 characters. This account can see students' details, so do not reuse a password."
      />
      <button className="button" data-kind="primary" disabled={busy}>
        {busy ? "Opening" : "Open the desk"}
      </button>
      <p role="status" className={styles.problem}>
        {problem}
      </p>
    </form>
  );
}
