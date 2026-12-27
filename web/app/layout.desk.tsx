import type { Metadata, Viewport } from "next";
import { Document } from "@/modules/ui/Document";

/** The organisers' site. It says nothing about itself to anyone who has not signed in. */
export const metadata: Metadata = {
  title: { default: "Sign in", template: "%s | Desk" },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#121110", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <Document>{children}</Document>;
}
