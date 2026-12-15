"use client";

import { useRef, type KeyboardEvent } from "react";
import Link from "next/link";
import { LandingWordmark } from "./LandingWordmark";
import { BookingEntry, LoginEntry } from "./editorial-cta";

const sections = [["Subjects", "#subjects"], ["How it works", "#how-it-works"], ["Tutor fit", "#tutor-fit"], ["Support", "#support"], ["Pricing", "#pricing"], ["FAQ", "#faq"]] as const;

export function EditorialHeader({ landing = false }: { landing?: boolean }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const toggle = useRef<HTMLElement>(null);

  function escape(event: KeyboardEvent<HTMLDetailsElement>) {
    if (event.key === "Escape" && menu.current?.open) {
      event.preventDefault();
      toggle.current?.focus();
      menu.current.open = false;
    }
  }

  return <header className="ed-header">
    <div className="ed-wrap ed-masthead">
      <div className="ed-brand"><LandingWordmark /><span aria-hidden="true">/ Bengaluru</span></div>
      {landing ? <>
        <nav aria-label="Main navigation" className="ed-desktop-nav">
          {sections.map(([label, href]) => <a key={href} href={href}>{label}</a>)}
        </nav>
        <div className="ed-header-actions"><LoginEntry placement="navbar" /><div className="ed-header-book"><BookingEntry placement="navbar" compact /></div>
          <details className="ed-menu" ref={menu} onKeyDown={escape}>
            <summary ref={toggle}>Menu <span aria-hidden="true">⌄</span></summary>
            <nav aria-label="Mobile navigation" onClick={event => {
              if (event.target instanceof Element && event.target.closest("a") && menu.current) menu.current.open = false;
            }}>
              {sections.map(([label, href]) => <a key={href} href={href}>{label}</a>)}
            </nav>
          </details>
        </div>
      </> : <Link className="ed-text-link" href="/">Back to Tutorama</Link>}
    </div>
  </header>;
}
