"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { EVENT } from "@/modules/event/config";
import styles from "@/modules/ui/SiteFrame.module.css";
import { ThemeSwitch } from "@/modules/ui/ThemeSwitch";
import { SignOut } from "./SignOut";

/** The header once signed in. The page that is open is marked for screen readers and in gold. */
export function MemberHeader({
  label,
  links,
}: {
  label: string;
  links: readonly (readonly [href: string, name: string])[];
}) {
  const here = usePathname();
  return (
    <header className={styles.header} data-member>
      <Link href="/" className={styles.brand}>
        {EVENT.name}
      </Link>
      <nav aria-label={label} className={styles.nav}>
        {links.map(([href, name]) => (
          <Link key={href} href={href} aria-current={here === href ? "page" : undefined}>
            {name}
          </Link>
        ))}
      </nav>
      <ThemeSwitch />
      <SignOut className={styles.signOut} />
    </header>
  );
}
