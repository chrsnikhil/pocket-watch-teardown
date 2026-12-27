import type { Metadata } from "next";
import { Suspense } from "react";
import styles from "@/modules/admin/Admin.module.css";
import { readAdminDesk } from "@/modules/admin/read";
import { TeamsDesk } from "@/modules/admin/TeamsDesk";

export const metadata: Metadata = { title: "Teams" };

export default function TeamsPage() {
  return (
    <Suspense
      fallback={
        <p role="status" className={styles.waiting}>
          Opening the teams
        </p>
      }
    >
      <Teams />
    </Suspense>
  );
}
async function Teams() {
  return <TeamsDesk first={await readAdminDesk()} />;
}
