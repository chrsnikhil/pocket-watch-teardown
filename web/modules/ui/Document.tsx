import { Cormorant_Garamond, Space_Grotesk } from "next/font/google";
import "@/app/globals.css";
import { THEME_SCRIPT } from "./theme";

const sans = Space_Grotesk({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const accent = Cormorant_Garamond({
  subsets: ["latin"],
  variable: "--font-accent",
  weight: "500",
  style: "italic",
  display: "swap",
});

/** The outermost page, shared by both sites. The script sets data-theme before React arrives, hence suppressHydrationWarning. */
export function Document({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${sans.variable} ${accent.variable}`} suppressHydrationWarning>
      {/* eslint-disable-next-line @next/next/no-head-element -- the app router has no other place for this script */}
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <a className="button skip" href="#main">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
