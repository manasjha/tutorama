import localFont from "next/font/local";
import type { ReactNode } from "react";
import "./tokens.css";
import "./primitives.css";

const display = localFont({
  src: "./fonts/Newsreader.ttf", variable: "--newsreader",
  weight: "200 800", display: "swap", preload: false,
});
const mono = localFont({
  src: "./fonts/IBMPlexMono-Regular.ttf", variable: "--plex",
  weight: "400", display: "swap", preload: false,
});

export function DesignFrame({ children, className, id }: { children: ReactNode; className: string; id?: string }) {
  return <div id={id} data-font="b" className={`v2 ${className} ${display.variable} ${mono.variable}`}>
    <a className="v2-skip" href="#main">Skip to content</a>
    {children}
  </div>;
}
