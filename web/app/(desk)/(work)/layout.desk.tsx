import { Suspense } from "react";
import styles from "@/modules/admin/Admin.module.css";
import { readMe } from "@/modules/admin/me";
import { MemberHeader } from "@/modules/session/MemberFrame";

const ADMIN = [
  ["/", "Teams"],
  ["/projects", "Projects"],
  ["/help", "Help"],
  ["/add", "Add teams"],
  ["/event", "Event"],
] as const;
const OTHERS = [["/help", "Help"]] as const;

export default function WorkLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <p role="status" className={styles.waiting}>
          Opening
        </p>
      }
    >
      <Work>{children}</Work>
    </Suspense>
  );
}
async function Work({ children }: { children: React.ReactNode }) {
  const { roles } = await readMe();
  return (
    <>
      <MemberHeader label="Organisers" links={roles.includes("admin") ? ADMIN : OTHERS} />
      <main id="main">{children}</main>
    </>
  );
}
