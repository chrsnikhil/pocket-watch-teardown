import type { Metadata } from "next";
import { Suspense } from "react";
import styles from "@/modules/admin/Admin.module.css";
import { EventDesk } from "@/modules/admin/EventDesk";
import { readEventDesk } from "@/modules/admin/read";

export const metadata: Metadata = { title: "Event" };

export default function EventPage() {
  return (
    <Suspense
      fallback={
        <p role="status" className={styles.waiting}>
          Opening the event page
        </p>
      }
    >
      <Event />
    </Suspense>
  );
}
async function Event() {
  return <EventDesk {...await readEventDesk()} />;
}
