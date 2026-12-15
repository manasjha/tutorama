import localFont from "next/font/local";
import type { ReactNode } from "react";
import "@/components/design-v2/tokens.css";
import "@/components/design-v2/primitives.css";
import "./editorial.css";

const display = localFont({
  src: "../design-v2/fonts/Newsreader.ttf", variable: "--newsreader",
  weight: "200 800", display: "swap", preload: false,
});
const mono = localFont({
  src: "../design-v2/fonts/IBMPlexMono-Regular.ttf", variable: "--plex",
  weight: "400", display: "swap", preload: false,
});

export function EditorialFrame({ children }: { children: ReactNode }) {
  return <div id="top" data-font="b" className={`v2 editorial ${display.variable} ${mono.variable}`}>
    <a className="ed-skip" href="#main">Skip to content</a>
    {children}
  </div>;
}
