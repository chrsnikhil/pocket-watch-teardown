"use client";

import styles from "./SignIn.module.css";

/** For someone who opens an old link, or the sign-in page, while still signed in. They were in all along. */
export function AlreadyIn({ name, to, go }: { name?: string; to: "/" | "/me"; go: string }) {
  return (
    <div className={styles.already}>
      <p>You are already signed in{name && ` as ${name}`}.</p>
      {/* a full load, so that nothing of this page's own state goes along */}
      <a className="button" data-kind="primary" href={to}>
        {go}
      </a>
    </div>
  );
}
