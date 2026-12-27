import type { Metadata } from "next";
import { Suspense } from "react";
import styles from "@/modules/admin/Admin.module.css";
import { readQueue } from "@/modules/admin/read";
import { HelpQueue } from "@/modules/mentoring/HelpQueue";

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
  return <HelpQueue {...await readQueue()} />;
}
