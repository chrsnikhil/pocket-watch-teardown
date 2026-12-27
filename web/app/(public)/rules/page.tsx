import type { Metadata } from "next";
import { EVENT } from "@/modules/event/config";
import styles from "./rules.module.css";

export const metadata: Metadata = { title: "Rules" };

const RULES: { title: string; items: string[] }[] = [
  {
    title: "Teams",
    items: [
      `Open to 1st and 2nd year CSE students. Teams have ${EVENT.team.min} to ${EVENT.team.max} members.`,
      "No one can switch teams after the hackathon starts.",
      "Be respectful to everyone, in WhatsApp groups and in every session.",
    ],
  },
  {
    title: "Building",
    items: [
      "All work begins after the start, at 9 AM on 29 December.",
      "Keep your code on GitHub or GitLab and push steadily across the three days. A large single commit may lead to disqualification.",
      "Plagiarism is not allowed.",
    ],
  },
  {
    title: "Daily check-in",
    items: [
      "Every member checks in on this site before 11:59 PM on 29 and 30 December.",
      "Until 10 AM the next morning it is accepted and marked late. After that, ask an organiser.",
      "If you are stuck, say so in your check-in and a mentor will be told.",
    ],
  },
  {
    title: "Submission",
    items: [
      "Submit by 6 PM on 31 December. You can submit as often as you like, and the last version before the deadline counts.",
      "Include a live link, a public repository with a README, and your slides. A demo video is optional.",
    ],
  },
  {
    title: "Results",
    items: [
      "Winners are told by email. Prizes and certificates are given out on campus.",
      "Every valid submission earns an e-certificate.",
    ],
  },
];

export default function RulesPage() {
  return (
    <div className={styles.page}>
      <h1>Rules</h1>
      {RULES.map((group) => (
        <section key={group.title}>
          <h2>{group.title}</h2>
          <ul>
            {group.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
