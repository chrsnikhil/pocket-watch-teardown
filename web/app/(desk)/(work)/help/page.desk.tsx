import type { Metadata } from "next";
import { Suspense } from "react";
import styles from "@/modules/admin/Admin.module.css";
import { readMe } from "@/modules/admin/me";
import { readMentorDesk } from "@/modules/admin/read";
import { MentorDesk } from "@/modules/mentoring/MentorDesk";

export const metadata: Metadata = { title: "Help" };

export default function HelpPage() {
  return (
    <Suspense
      fallback={
        <p role="status" className={styles.waiting}>
          Opening the questions
        </p>
      }
    >
      <Help />
    </Suspense>
  );
}
async function Help() {
  const [me, desk] = await Promise.all([readMe(), readMentorDesk()]);
  return desk ? (
    <MentorDesk first={desk} me={me.name || "a mentor"} admin={me.roles.includes("admin")} />
  ) : (
    <p className={styles.waiting}>Judging opens after the deadline. There is nothing to do yet.</p>
  );
}
