import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import "./preview.css";

const source = localFont({ src: "./fonts/SourceSerif4.ttf", variable: "--source-serif", weight: "200 900", display: "swap" });
const inter = localFont({ src: "./fonts/Inter.ttf", variable: "--inter", weight: "100 900", display: "swap" });
const plex = localFont({ src: "../../src/components/design-v2/fonts/IBMPlexMono-Regular.ttf", variable: "--plex", weight: "400", display: "swap" });
const newsreader = localFont({ src: "../../src/components/design-v2/fonts/Newsreader.ttf", variable: "--newsreader", weight: "200 800", display: "swap", preload: false });
const manrope = localFont({ src: "../../src/app/fonts/Manrope-Variable.ttf", variable: "--manrope", weight: "400 700", display: "swap", preload: false });
const wordmark = localFont({ src: "../../src/app/fonts/Poppins-Bold.ttf", variable: "--wordmark", weight: "700", display: "swap" });

export const metadata: Metadata = {
  title: "Tutorama · Design System v2",
  description: "Private design review with synthetic Tutorama examples.",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={[source, inter, plex, newsreader, manrope, wordmark].map(font => font.variable).join(" ")}>
      <body>{children}</body>
    </html>
  );
}
