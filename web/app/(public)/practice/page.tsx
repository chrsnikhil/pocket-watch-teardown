import type { Metadata } from "next";
import { PracticeCheckIn } from "@/modules/checkin/PracticeCheckIn";
import styles from "./practice.module.css";

export const metadata: Metadata = {
  title: "Practise a check-in",
  description: "Try winding the watch before the event starts.",
};

export default function PracticePage() {
  return (
    <div className={styles.page}>
      <h1>Wind the watch</h1>
      <p>
        This is how you check in each day. Practise here as often as you like. Nothing on this page
        is saved.
      </p>
      <PracticeCheckIn />
    </div>
  );
}
