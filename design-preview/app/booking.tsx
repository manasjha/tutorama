"use client";

import { useEffect, useRef, useState } from "react";
import {
  Action, ActionBar, AppointmentHeader, Choice, DateStrip, Document, Empty, Notice, Receipt, Skeleton,
  Status, StepHeader, TextField, TutorEvidence, type Tone,
} from "@/components/design-v2/primitives";
import { dates, introductoryQuote as quote, longTopic, nextClass, sampleTutor, slots, topics, type DateValue } from "./fixtures";

const steps = ["Topics", "Date and time", "Tutor", "Review"] as const;
const titles = ["What should the class cover?", "Choose a class time.", "Meet the recommended tutor.", "Review your class."] as const;
const descriptions = [
  "Pick one or two topics to give the tutor a starting point.",
  "All times are in Indian Standard Time. Each class lasts 50 minutes.",
  "Your time is held while you review this match.",
  "Check the tutor, time and price before continuing.",
] as const;
const paymentStates: Record<string, { label: string; tone: Tone; title: string; copy: string }> = {
  disabled: { label: "Checkout unavailable", tone: "neutral", title: "Checkout is currently unavailable", copy: "No payment has been taken. This example stops at review." },
  pending: { label: "Payment pending", tone: "warning", title: "Waiting for payment confirmation", copy: "Check the status before trying to pay again." },
  failed: { label: "Payment failed", tone: "danger", title: "Payment was unsuccessful", copy: "Check payment status before making another attempt." },
};

export function Booking({ scenario, home }: { scenario: string; home: () => void }) {
  const review = ["disabled", "pending", "failed", "confirmed", "regular"].includes(scenario);
  const [step, setStep] = useState(review ? 3 : scenario === "held" ? 2 : ["slots", "slow", "expired", "unavailable"].includes(scenario) ? 1 : 0);
  const [query, setQuery] = useState(scenario === "no-results" ? "satellite" : "");
  const [selected, setSelected] = useState<string[]>(review || step > 0 ? ["linear"] : []);
  const [day, setDay] = useState<DateValue>(scenario === "unavailable" ? "20" : "18");
  const [time, setTime] = useState(review || scenario === "held" ? "5:30 pm" : "");
  const [expired, setExpired] = useState(scenario === "expired");
  const [load, setLoad] = useState<"start" | "retry" | "error" | "ready">(scenario === "slow" ? "start" : "ready");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const catalog = scenario === "long" ? [...topics, longTopic] : topics;
  const picked = catalog.filter(topic => selected.includes(topic.id));
  const filtered = catalog.filter(topic => (topic.name + " " + topic.area).toLowerCase().includes(query.trim().toLowerCase()));
  const confirmed = scenario === "confirmed";
  const regular = scenario === "regular";
  const total = regular ? quote.regular : quote.first;
  const status = paymentStates[scenario] ?? paymentStates.disabled;
  const selectedDate = dates.find(date => date.date === day)!;
  const paymentItems = regular ? [{ label: "Regular class", amount: quote.regular }]
    : [{ label: "Regular class", amount: quote.regular }, { label: "First-class discount", amount: quote.discount }];

  useEffect(() => {
    if (load !== "start" && load !== "retry") return;
    const timer = window.setTimeout(() => setLoad(load === "start" ? "error" : "ready"), load === "start" ? 2200 : 850);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (!checking) return;
    const timer = window.setTimeout(() => setChecking(false), 850);
    return () => window.clearTimeout(timer);
  }, [checking]);

  function move(next: number) {
    setError("");
    setStep(next);
    requestAnimationFrame(() => title.current?.focus());
  }

  function chooseTopic(id: string, checked: boolean) {
    setError("");
    setSelected(current => checked ? current.length < 2 ? [...current, id] : current : current.filter(value => id !== value));
  }

  function forward() {
    if (step === 0 && !selected.length) {
      setError("Choose at least one topic to continue.");
      requestAnimationFrame(() => document.getElementById("topic-search")?.focus());
      return;
    }
    if (step === 1 && (!time || expired)) return;
    move(step + 1);
  }

  return <section className="layout flow-grid booking-flow">
    <header className="flow-intro">
      {confirmed ? <p className="v2-meta">Booking confirmation</p> : <StepHeader steps={steps} current={step} />}
      <h1 ref={title} tabIndex={-1}>{confirmed ? "Your class is confirmed." : titles[step]}</h1>
      <p>{confirmed ? "Here are the details for the next class in this synthetic example." : descriptions[step]}</p>
      {step < 2 && <p className="flow-context">Maths <span aria-hidden="true">/</span> Class 8 · CBSE</p>}
    </header>
    <div className="flow-panel">
      {step === 0 && <Document title="Topics for this class" label="Learning requirements">
        <div className="field-stack">
          <TextField id="topic-search" label="Search topics" type="search" placeholder="e.g. equations" value={query}
            onChange={event => setQuery(event.target.value)} error={error} />
          <p className="v2-small" role="status">{picked.length} of 2 topics selected</p>
          {filtered.length ? <fieldset className="topics"><legend className="v2-sr">Choose up to two topics</legend>
            {filtered.map(topic => <Choice key={topic.id} appearance="row" label={topic.name} detail={topic.area}
              checked={selected.includes(topic.id)} disabled={selected.length === 2 && !selected.includes(topic.id)}
              onChange={event => chooseTopic(topic.id, event.target.checked)} />)}
          </fieldset> : <><Empty title="No topics found">Try a shorter search or clear the search to see all topics.</Empty>
            <Action look="secondary" onClick={() => setQuery("")}>Clear search</Action></>}
          {picked.length > 0 && <div className="selected-summary"><strong>Selected topics</strong><p>{picked.map(topic => topic.name).join(" · ")}</p></div>}
        </div>
      </Document>}
      {step === 1 && <Document title="Available times" label="December 2026 · IST">
        <div className="field-stack">
          {expired && <Notice tone="warning" title="Your hold has expired">Choose another available time. Your topics are still here.</Notice>}
          {load === "start" || load === "retry" ? <Skeleton label="Checking availability…" /> :
            load === "error" ? <><Notice tone="danger" title="We couldn’t load times">Your selections are still here.</Notice>
              <Action look="secondary" icon="retry" onClick={() => setLoad("retry")}>Retry availability</Action></> :
              <>
                <DateStrip dates={dates} active={day} onSelect={value => { setDay(value); setTime(""); }} />
                <fieldset>
                  <legend className="v2-small">Start time · IST</legend>
                  <div className="slot-grid">{slots[day].map(slot => <Choice key={slot.time} mode="radio" name="slot" appearance="tile" label={slot.time}
                    detail={slot.available ? (time === slot.time ? "Selected" : "Available") : "Unavailable"} disabled={!slot.available}
                    checked={time === slot.time} onChange={() => { setTime(slot.time); setExpired(false); }} />)}</div>
                </fieldset>
                {!slots[day].some(slot => slot.available) && <Empty title="No times available">Try another date.</Empty>}
                {time && <p className="selected-summary v2-tabular" role="status">{selectedDate.label} · {time} IST · 50 minutes</p>}
              </>}
        </div>
      </Document>}
      {step === 2 && <Document title="Your tutor and time" label="Tutor pairing">
        <div className="field-stack">
          <AppointmentHeader subject="Maths · Class 8" date={selectedDate.label} time={time + " IST · 50 minutes"}
            status={<Status tone="info">Time held</Status>} />
          <TutorEvidence name={sampleTutor} detail="Sample tutor · Maths · CBSE Class 8" />
          <Notice title="Your selection is temporarily held">
            Review the class while the time is held. You can go back to change it.
          </Notice>
        </div>
      </Document>}
      {step === 3 && <div className="review-stack">
        <Document title={confirmed ? "Your next class" : "Session details"} label={confirmed ? "Confirmation example" : "Booking review"}>
          <AppointmentHeader subject="Maths · 50 minutes" date={confirmed ? nextClass.date : selectedDate.label}
            time={confirmed ? nextClass.time : time + " IST"} status={<Status tone={confirmed ? "success" : "info"}>{confirmed ? "Confirmed" : "Time held"}</Status>} />
          <p className="review-topic">{picked.map(topic => topic.name).join(" · ")}</p>
          <TutorEvidence name={sampleTutor} detail="Sample tutor · Home class in HSR Layout" />
        </Document>
        <Receipt items={paymentItems} total={total} reference={confirmed ? "SAMPLE-DEC18" : undefined}
          status={<Status tone={confirmed ? "success" : status.tone}>{confirmed ? "Payment confirmed · example" : status.label}</Status>} />
        {confirmed ? <Notice tone="success" title="Confirmation example">This sample represents a provider-confirmed class.</Notice>
          : <Notice title={status.title} tone={status.tone}><p>{status.copy}</p></Notice>}
      </div>}
      <ActionBar sticky={step === 3} summary={step === 3 && !confirmed ? <p className="v2-tabular"><strong>{total}</strong> <span className="v2-small">payable</span></p> : undefined}>
        {step > 0 && !confirmed && <Action look="text" icon="back" onClick={() => move(step - 1)}>Back</Action>}
        {step < 3 && <Action icon="arrow" onClick={forward} disabled={step === 1 && (!time || expired || load !== "ready")}>
          {["Continue to timing", "Review tutor", "Review class"][step]}
        </Action>}
        {step === 3 && (confirmed ? <Action icon="arrow" onClick={home}>Back to parent home</Action> :
          ["pending","failed"].includes(scenario) ? <Action look="secondary" icon="retry" isLoading={checking} loadingText="Checking status…" onClick={() => setChecking(true)}>Check payment status</Action>
            : <Action disabled>Checkout unavailable</Action>)}
      </ActionBar>
    </div>
  </section>;
}
