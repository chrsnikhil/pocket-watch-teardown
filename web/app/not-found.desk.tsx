import Link from "next/link";
import styles from "@/modules/session/SignIn.module.css";

export default function NotFound() {
  return (
    <main id="main" className={styles.page}>
      <h1>There is no page here</h1>
      <p>
        <Link href="/">Go back</Link>
      </p>
    </main>
  );
}
