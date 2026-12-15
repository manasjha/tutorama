"use client";

import { useRef, useState } from "react";
import { LandingWordmark } from "@/components/landing/LandingWordmark";
import { Action, Choice, Document, Notice, SelectField, Status, TextField } from "@/components/design-v2/primitives";
import { Booking } from "./booking";
import { Dashboard } from "./dashboard";
import { Landing } from "./landing";
import { Onboarding } from "./onboarding";

const scenarios = {
  landing: { normal: "Landing hero" },
  onboarding: { normal: "Student basics", preferences: "Learning preferences", long: "Long student name" },
  booking: {
    normal: "Topic selection", long: "Long topic", "no-results": "No search results", slots: "Available times", unavailable: "No available slots",
    held: "Held time", expired: "Expired hold", slow: "Slow availability and retry",
    disabled: "Checkout unavailable", regular: "Regular class receipt", pending: "Payment pending", failed: "Payment failed", confirmed: "Confirmed class",
  },
  home: { normal: "Returning parent", first: "First-class offer", pending: "Awaiting tutor", "no-history": "Empty class history", long: "Long student name" },
  components: { normal: "Reusable states" },
} as const;
type Scene = keyof typeof scenarios;
const navigation: readonly { id: Scene; text: string }[] = [
  { id: "landing", text: "Landing" }, { id: "onboarding", text: "Onboarding" },
  { id: "booking", text: "Booking" }, { id: "home", text: "Parent home" },
];

function Examples() {
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(true);
  return <section className="layout dashboard">
    <header className="dashboard-title"><div><p className="v2-meta">Design system</p><h1>Component states</h1></div></header>
    <div className="dashboard-grid">
      <Document title="Actions">
        <div className="field-stack">
          <div className="choice-wrap">
            <Action isLoading={busy} loadingText="Checking…" onClick={() => { setBusy(true); window.setTimeout(() => setBusy(false), 850); }}>Check status</Action>
            <Action look="secondary" icon="retry" onClick={() => setShow(true)}>Retry</Action>
            <Action look="text" onClick={() => setShow(!show)} aria-pressed={show}>Toggle message</Action>
            <Action look="icon" icon="close" aria-label="Dismiss sample message" onClick={() => setShow(false)} />
            <Action disabled>Unavailable</Action>
          </div>
          {show && <Notice tone="success" title="Status feedback">Example of a labelled, dismissible message.</Notice>}
        </div>
      </Document>
      <Document title="Fields and selection">
        <div className="field-stack">
          <TextField label="Student name" hint="Use the name the student goes by." error="Enter the student’s name." />
          <TextField label="Account email" defaultValue="parent@example.com" disabled hint="Example of an unavailable field." />
          <Choice label="Unavailable option" disabled />
          <div className="choice-wrap"><Status tone="warning">Awaiting assignment</Status><Status tone="danger">Cancelled</Status></div>
        </div>
      </Document>
    </div>
  </section>;
}

export function Review() {
  const [scene, setScene] = useState<Scene>("landing");
  const [scenario, setScenario] = useState("normal");
  const [font, setFont] = useState("a");
  const main = useRef<HTMLElement>(null);
  const [revision, setRevision] = useState(0);

  function navigate(next: Scene, state = "normal") {
    setScene(next);
    setScenario(state);
    setRevision(current => current + 1);
    requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      main.current?.focus({ preventScroll: true });
    });
  }

  return <div className="v2" data-font={font} data-scene={scene}>
    <a href="#main" className="skip-link">Skip to preview</a>
    <header className="masthead">
      <div className="layout masthead-inner">
        <LandingWordmark className="preview-wordmark" />
        <a className="review-label" href="#review-controls" aria-label="Design review controls">Preview · sample data <span aria-hidden="true">↘</span></a>
      </div>
      <nav className="layout scene-nav" aria-label="Preview compositions">
        {navigation.map(({id, text}) => <button type="button" key={id} aria-current={scene === id ? "page" : undefined}
          onClick={() => navigate(id)}>{text}</button>)}
      </nav>
    </header>
    <main id="main" ref={main} tabIndex={-1}>
      <div key={revision} className="scene">
        {scene === "landing" && <Landing start={() => navigate("onboarding")} />}
        {scene === "onboarding" && <Onboarding scenario={scenario} complete={() => navigate("home", "first")} />}
        {scene === "booking" && <Booking scenario={scenario} home={() => navigate("home")} />}
        {scene === "home" && <Dashboard scenario={scenario} book={() => navigate("booking")} />}
        {scene === "components" && <Examples />}
      </div>
    </main>
    <section className="review-controls" id="review-controls" aria-labelledby="review-heading">
      <div className="layout review-controls-inner">
        <div className="review-title"><h2 id="review-heading">Design review controls</h2><p className="v2-small">Synthetic examples. Changes stay in this preview.</p></div>
        <SelectField label="Typography" value={font} onChange={event => setFont(event.target.value)}>
          <option value="a">A · Source Serif 4 / Inter / IBM Plex Mono</option>
          <option value="b">B · Newsreader / Manrope / IBM Plex Mono</option>
        </SelectField>
        <SelectField label="Preview state" value={scenario} onChange={event => navigate(scene, event.target.value)}>
          {Object.entries(scenarios[scene]).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
        </SelectField>
        <Action look="secondary" onClick={() => navigate(scene === "components" ? "landing" : "components")}>
          {scene === "components" ? "Back to landing" : "Component states"}
        </Action>
      </div>
    </section>
  </div>;
}
