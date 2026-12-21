"use client";

import Image from "next/image";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/design-v2/primitives";
import { report, saveIntent, type Selection } from "@/features/booking/landing-intent";
import type { objectives } from "@/features/booking/model";
import { grades, boards } from "@/features/learning/options";
import { analyticsEvents as events } from "@/lib/analytics/events";
import { launchAreaLabel } from "@/lib/constants/serviceArea";
import { supportedSubjects } from "@/lib/constants/subjects";
import { publicRoutes } from "@/lib/constants/routes";
import { Carousel } from "./Carousel";
import type { LandingPrice } from "./public-content";

const goals = {
  learn_from_scratch: "Learn basics",
  concept_clarity: "Concept clarity",
  problem_solving: "Solve problems",
  exam_preparation: "Exam prep",
  clear_doubts: "Clear doubts",
  revision: "Revision",
} satisfies Record<keyof typeof objectives, string>;

const fields = [
  ["grade", "Class", grades],
  ["board", "Board", boards],
  ["subject", "Subject", supportedSubjects],
  ["goal", "Learning goal", Object.keys(goals)],
] as const;

const Booking = createContext<{
  values: Selection;
  edit: (key: keyof Selection, value: string, source?: string) => void;
} | null>(null);

export function BookingProvider({ children }: { children: React.ReactNode }) {
  const [values, setValues] = useState<Selection>({ grade: "", board: "", subject: "", goal: "" });
  const started = useRef(false);
  function edit(key: keyof Selection, value: string, source = "hero") {
    if (!started.current) report(events.landingBookingFormStarted);
    started.current = true;
    if (key === "subject" && value) report(events.landingSubjectSelected, { subject: value, source });
    setValues((old) => ({ ...old, [key]: value }));
  }
  return <Booking.Provider value={{ values, edit }}>{children}</Booking.Provider>;
}

export function LandingHero({
  price,
  reports,
  offer,
  commitment,
}: {
  price: LandingPrice;
  reports: boolean;
  offer: boolean;
  commitment: boolean;
}) {
  const { values, edit } = useContext(Booking)!;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const label = offer ? `Book your first class at ${price.introductory}` : "Book a class";
  useEffect(() => {
    if (!busy) return;
    const reset = () => setBusy(false);
    const timer = setTimeout(reset, 10000);
    window.addEventListener("pageshow", reset);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pageshow", reset);
    };
  }, [busy]);
  return (
    <section className="ed-wrap lp-hero" aria-labelledby="landing-title">
      <Carousel reports={reports} offer={offer && commitment && price.introductory === "₹199"} />
      <form
        id="booking"
        action={publicRoutes.login}
        onSubmit={(e) => {
          e.preventDefault();
          if (busy) return;
          report(events.landingPrimaryCtaClicked, { cta_location: "hero", cta_text: label });
          if (!saveIntent(values)) {
            setFailed(true);
            report(events.landingBookingFormFailed, { reason: "invalid_or_unavailable_storage" });
            return;
          }
          setBusy(true);
          report(events.landingBookingFormSubmitted, { subject: values.subject });
          location.assign(publicRoutes.login);
        }}
      >
        <h1 id="landing-title">
          Personal tutoring, <em>at home.</em>
        </h1>
        <p className="lp-meta">
          <Icon name="pin" />
          {launchAreaLabel} <span>·</span> Classes {grades[0]}–{grades.at(-1)} <span>·</span> {boards.join(" & ")}
        </p>
        <div className="lp-fields">
          {fields.map(([key, title, items]) => (
            <label key={key}>
              {title}
              <select id={`hero-${key}`} value={values[key]} onChange={(e) => edit(key, e.target.value)}>
                <option value="">Select {key === "grade" ? "class" : key}</option>
                {items.map((item) => (
                  <option key={item} value={item}>
                    {key === "goal" ? goals[item as keyof typeof goals] : key === "grade" ? "Class " + item : item}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <button className="ed-button" disabled={busy}>
          {busy ? "Continuing…" : label}
          <Icon name="arrow" />
        </button>
        <p className="lp-note">
          {offer && "For eligible families · "}
          {price.regular} regular · {price.minutes} minutes
        </p>
        {failed && (
          <p role="alert">
            Couldn’t save your selections. Try again or{" "}
            <a className="underline" href={publicRoutes.login}>
              continue without them
            </a>
            .
          </p>
        )}
      </form>
    </section>
  );
}

const subjects = [
  ["mathematics", "Mathematics", "Concepts and problem-solving."],
  ["science", "Science", "Understand how things work."],
  ["social-studies", "Social Studies", "History, civics and geography."],
];

export function SubjectCards() {
  const { values, edit } = useContext(Booking)!;
  return (
    <div className="lp-subjects">
      {supportedSubjects.map((subject, i) => {
        const [file, label, text] = subjects[i];
        return (
          <button
            key={subject}
            aria-pressed={values.subject === subject}
            onClick={() => {
              edit("subject", subject, "card");
              document.getElementById("hero-subject")?.focus({ preventScroll: true });
              document.getElementById("booking")?.scrollIntoView({ block: "center" });
            }}
          >
            <Image
              src={`/illustrations/landing/subjects/${file}.webp`}
              width={1536}
              height={1152}
              sizes="(min-width: 768px) 30vw, 135px"
              alt=""
            />
            <span>
              <strong>{label}</strong>
              {text}
            </span>
          </button>
        );
      })}
    </div>
  );
}
