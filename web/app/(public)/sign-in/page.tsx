import type { Metadata } from "next";
import { EVENT } from "@/modules/event/config";
import { demo } from "@/modules/session/demo";
import { SignIn } from "@/modules/session/SignIn";
import styles from "@/modules/session/SignIn.module.css";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Open your team page with the code EICON sent to your team leader.",
};

export default function SignInPage() {
  return (
    <div className={styles.page}>
      <h1>Open your team page</h1>
      <p>
        EICON sends each registered team a code. Your team leader has it. Not registered yet?{" "}
        <a href={EVENT.registerUrl}>Register your team</a> first.
      </p>
      <SignIn />
      {demo() && (
        <form method="post" action="/auth/demo" className={styles.demo}>
          <h2>Preview on this computer</h2>
          <p className="muted">
            A made-up student in a made-up team, for trying the site. This part never appears on the
            live site.
          </p>
          <button className="button">Open as a student</button>
        </form>
      )}
    </div>
  );
}
