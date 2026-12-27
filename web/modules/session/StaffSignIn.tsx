"use client";

import { useEffect, useRef, useState } from "react";
import { Refused } from "@/lib/refused";
import { browserClient, patience } from "@/lib/supabase/browser";
import { Password } from "@/modules/ui/Password";
import { useTask } from "@/modules/ui/useTask";
import { signIn } from "./enter";
import styles from "./SignIn.module.css";

const WRONG = "That email or password is not right.";
/** A full load starts the new session cleanly. The button stays busy until the new page is here. */
const into = async () => {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- see above
  location.assign("/");
  await new Promise(() => {});
};

export function StaffSignIn() {
  const { busy, problem, run } = useTask();
  const enter = (form: FormData) =>
    run(async () => {
      await signIn(
        String(form.get("email")).trim().toLowerCase(),
        String(form.get("password")),
        WRONG,
      );
      const { data } = await browserClient().rpc("who_am_i").abortSignal(patience());
      if (!(data as { roles: string[] } | null)?.roles.length) {
        await browserClient().auth.signOut({ scope: "local" });
        throw new Refused(WRONG);
      }
      await into();
    });
  return (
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
      <button className="button" data-kind="primary" disabled={busy}>
        {busy ? "Opening" : "Sign in"}
      </button>
      <p role="status" className={styles.problem}>
        {problem}
      </p>
    </form>
  );
}

/** An invitation works once. It makes the account, or gives an existing one a new password. */
export function AcceptInvite() {
  const { busy, problem, run } = useTask();
  const [code, setCode] = useState("");
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const sent = decodeURIComponent(location.hash.slice(1)) || field.current!.value;
    history.replaceState(null, "", location.pathname);
    queueMicrotask(() => setCode(sent));
  }, []);
  const accept = (form: FormData) =>
    run(async () => {
      const password = String(form.get("password"));
      if (password.length < 10) throw new Refused("Use at least 10 characters.");
      const { data: email, error } = await browserClient()
        .rpc("accept_invite", { p_code: code, p_password: password })
        .abortSignal(patience());
      if (error?.message.includes("bad_code"))
        throw new Refused(
          "This invitation has been used, replaced or is older than seven days. Ask an admin for a new one.",
        );
      if (error?.message.includes("weak_password"))
        throw new Refused("Use between 10 and 72 characters.");
      if (error) throw new Error(error.message);
      await signIn(email, password, WRONG);
      await into();
    });
  return (
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        accept(new FormData(e.currentTarget));
      }}
    >
      <label className="field">
        <span>Invitation code</span>
        <input
          ref={field}
          className={styles.code}
          name="code"
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="K7QM-4TXP-9ABC"
        />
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
