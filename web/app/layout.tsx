import type { Metadata, Viewport } from "next";
import { EVENT } from "@/modules/event/config";
import { Document } from "@/modules/ui/Document";

export const metadata: Metadata = {
  title: {
    default: `${EVENT.name}, online hackathon by ${EVENT.host}`,
    template: `%s | ${EVENT.name}`,
  },
  description: `Three days to build a web project that works. Online, ${EVENT.dates}, for 1st and 2nd year CSE students at LICET.`,
};
export const viewport: Viewport = { themeColor: "#121110", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <Document>{children}</Document>;
}
