import { Suspense } from "react";
import { Announcements } from "@/modules/announcements/Announcements";
import { readAnnouncements } from "@/modules/announcements/read";
import { KeepFresh } from "@/modules/teams/KeepFresh";
import { readDesk } from "@/modules/teams/readDesk";
import { TeamDesk } from "@/modules/teams/TeamDesk";
import styles from "@/modules/teams/TeamDesk.module.css";

export default function MyTeamPage() {
  return (
    <Suspense
      fallback={
        <p role="status" className={styles.waiting}>
          Opening your team page
        </p>
      }
    >
      <MyTeam />
    </Suspense>
  );
}
async function MyTeam() {
  const [desk, news] = await Promise.all([readDesk(), readAnnouncements()]);
  return (
    <TeamDesk desk={desk}>
      <Announcements first={news} />
      <KeepFresh print={desk.print} />
    </TeamDesk>
  );
}
