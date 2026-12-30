import { Suspense } from "react";
import styles from "@/modules/admin/Admin.module.css";
import { type Role, readMe } from "@/modules/admin/me";
import { MemberHeader } from "@/modules/session/MemberFrame";

/** Each page, and who has work there. */
const PAGES: readonly (readonly [href: string, name: string, roles: readonly Role[]])[] = [
  ["/", "Teams", ["admin"]],
  ["/projects", "Projects", ["admin"]],
  ["/judging", "Judging", ["admin", "judge"]],
  ["/help", "Help", ["admin", "mentor"]],
  ["/add", "Add teams", ["admin"]],
  ["/event", "Event", ["admin"]],
];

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
  const mine = PAGES.filter(([, , who]) => who.some((r) => roles.includes(r)));
  return (
    <>
      <MemberHeader label="Organisers" links={mine.map(([href, name]) => [href, name])} />
      <main id="main">{children}</main>
    </>
  );
}
