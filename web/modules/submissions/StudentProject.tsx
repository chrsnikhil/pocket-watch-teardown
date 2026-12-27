"use client";

import { useRouter } from "next/navigation";
import { studentActions } from "./actions";
import { ProjectForm } from "./ProjectForm";
import type { Project, Submission } from "./project";

export function StudentProject(props: {
  team: string;
  project: Project | null;
  submission: Submission | null;
  closes: string;
}) {
  const router = useRouter();
  return <ProjectForm {...props} actions={studentActions} onHandedIn={() => router.refresh()} />;
}
