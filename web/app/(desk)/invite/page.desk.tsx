import type { Metadata } from "next";
import styles from "@/modules/session/SignIn.module.css";
import { AcceptInvite } from "@/modules/session/StaffSignIn";

export const metadata: Metadata = { title: "Invitation" };

export default function InvitePage() {
  return (
    <main id="main" className={styles.page}>
      <h1>Your invitation</h1>
      <AcceptInvite />
    </main>
  );
}
