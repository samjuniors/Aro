import type { Metadata, Viewport } from "next";
import { DM_Sans, Inter, JetBrains_Mono, Newsreader, Space_Grotesk } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--f-inter", display: "swap" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--f-jbmono", display: "swap" });
const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--f-grotesk", display: "swap" });
/* editorial design-profile fonts (html[data-design="editorial"]) */
const newsreader = Newsreader({ subsets: ["latin"], variable: "--f-newsreader", display: "swap" });
const dmSans = DM_Sans({ subsets: ["latin"], variable: "--f-dmsans", display: "swap" });

export const metadata: Metadata = {
  title: "OLYQA — Agent Workbench",
  description:
    "OLYQA Workbench prototype: one session, every surface — multi-agent threads, diff-centric review, parallel runs, skills and connectors. OLYQA Agent by samjuniors, based on Hermes Agent by Nous Research.",
  keywords: ["OLYQA", "OLYQA Agent", "OLYQA Desktop", "samjuniors", "AI agent", "Hermes Agent"],
  authors: [{ name: "samjuniors" }],
  icons: {
    icon: "/olyqa-icon.svg",
  },
  openGraph: {
    title: "OLYQA — Agent Workbench",
    description: "One session, every surface — the OLYQA Agent workbench by samjuniors",
    siteName: "OLYQA",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#06070A",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="obsidian" className={`${inter.variable} ${jetbrains.variable} ${grotesk.variable} ${newsreader.variable} ${dmSans.variable}`} suppressHydrationWarning>
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
