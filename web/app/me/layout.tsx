import type { Metadata } from "next";
import { MemberHeader } from "@/modules/session/MemberFrame";
import { SiteFooter } from "@/modules/ui/SiteFrame";

export const metadata: Metadata = { title: "My team", robots: { index: false } };

export default function MemberLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <MemberHeader
        label="Your pages"
        links={[
          ["/me#today", "Today"],
          ["/me#problem", "Problem"],
          ["/me#project", "Project"],
          ["/me#help", "Help"],
          ["/me#team", "Team"],
          ["/me#card", "ID card"],
        ]}
      />
      <main id="main">{children}</main>
      <SiteFooter />
    </>
  );
}
