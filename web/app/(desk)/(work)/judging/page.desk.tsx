import type { Metadata } from "next";
import { Suspense } from "react";
import styles from "@/modules/admin/Admin.module.css";
import { readJudgeDesk } from "@/modules/admin/read";
import { JudgingDesk } from "@/modules/judging/JudgingDesk";

export const metadata: Metadata = { title: "Judging" };

export default function JudgingPage() {
  return (
    <Suspense
      fallback={
        <p role="status" className={styles.waiting}>
          Opening the projects
        </p>
      }
    >
      <Judging />
    </Suspense>
  );
}
async function Judging() {
  return <JudgingDesk first={await readJudgeDesk()} />;
}
