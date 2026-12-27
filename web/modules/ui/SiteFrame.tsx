import Link from "next/link";
import { EVENT } from "@/modules/event/config";
import styles from "./SiteFrame.module.css";
import { ThemeSwitch } from "./ThemeSwitch";

export function SiteHeader() {
  return (
    <header className={styles.header}>
      <Link href="/" className={styles.brand}>
        {EVENT.name}
      </Link>
      <nav aria-label="Main" className={styles.nav}>
        <Link href="/tracks">Tracks</Link>
        <Link href="/#schedule">Schedule</Link>
        <Link href="/rules">Rules</Link>
      </nav>
      <ThemeSwitch />
      <Link href="/me" prefetch={false} className={styles.team}>
        My team
      </Link>
      <a className="button" data-kind="primary" href={EVENT.registerUrl}>
        Register<span>&nbsp;now</span>
      </a>
    </header>
  );
}

export function SiteFooter() {
  const { contact } = EVENT;
  return (
    <footer className={styles.footer}>
      <p>
        {EVENT.host}, {EVENT.hostLong}
        <br />
        {EVENT.department}
      </p>
      <p>
        <Link href="/rules">Rules</Link>
        <br />
        <Link href="/tracks">Tracks</Link>
        <br />
        <Link href="/practice">Practise a check-in</Link>
      </p>
      <p>
        <a href={`mailto:${contact.email}`}>{contact.email}</a>
        <br />
        <a href={`https://www.instagram.com/${contact.instagram}/`}>
          Instagram: {contact.instagram}
        </a>
      </p>
      <p className="muted">
        Pocket watch model and teardown by{" "}
        <a href="https://github.com/chrsnikhil/pocket-watch-teardown">chrsnikhil</a>
      </p>
    </footer>
  );
}
