import type { Metadata } from "next";
import { Suspense } from "react";
import styles from "@/modules/admin/Admin.module.css";
import { ProjectsDesk } from "@/modules/admin/ProjectsDesk";
import { readAdminDesk } from "@/modules/admin/read";

export const metadata: Metadata = { title: "Projects" };

export default function ProjectsPage() {
  return (
    <Suspense
      fallback={
        <p role="status" className={styles.waiting}>
          Opening the projects
        </p>
      }
    >
      <Projects />
    </Suspense>
  );
}
async function Projects() {
  return <ProjectsDesk first={await readAdminDesk()} />;
}
