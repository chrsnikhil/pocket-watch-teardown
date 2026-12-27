import Link from "next/link";
import styles from "@/modules/teams/TeamDesk.module.css";

export function NoPage() {
  return (
    <div className={styles.page}>
      <h1>There is no page here</h1>
      <p>
        Go to the <Link href="/">home page</Link> or <Link href="/me">your team page</Link>.
      </p>
    </div>
  );
}
