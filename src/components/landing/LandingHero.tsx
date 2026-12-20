import Image from "next/image";

import homeTutoring from "../../../public/illustrations/h01-home-tutoring.webp";
import { Icon } from "@/components/design-v2/primitives";
import type { objectives } from "@/features/booking/model";
import { grades } from "@/features/learning/options";
import { launchAreaLabel, launchServiceArea } from "@/lib/constants/serviceArea";
import { supportedSubjects } from "@/lib/constants/subjects";
import { BookingEntry, LoginEntry } from "./editorial-cta";
import { publicPrice } from "./public-content";

const needLabels = {
  learn_from_scratch: "learn the basics",
  concept_clarity: "build understanding",
  problem_solving: "practise problems",
  exam_preparation: "prepare for an exam",
  clear_doubts: "clear doubts",
  revision: "revise a topic",
} satisfies Record<keyof typeof objectives, string>;

function Blank({ name, label, children, value }: { name: string; label: string; children: React.ReactNode; value: string }) {
  const id = `hero-${name}`;
  return <div className="ed-blank">
    <label htmlFor={id}>{label}</label>
    <select id={id} name={name} defaultValue={value}>{children}</select>
  </div>;
}

export function LandingHero() {
  return <section className="ed-hero" aria-labelledby="landing-title">
    <div className="ed-wrap ed-hero-grid">
      <div className="ed-hero-copy">
        <p className="ed-location"><Icon name="pin" /> <span>Home tutoring in {launchAreaLabel} · <span className="whitespace-nowrap">Classes {grades[0]}–{grades.at(-1)}</span></span></p>
        <h1 id="landing-title">A tutor for the chapter <em>that won’t click.</em></h1>
        <p className="ed-hero-lede">In-person home tutoring, one class at a time.</p>
        <fieldset className="ed-exercise">
          <legend className="sr-only">Tell us what your child needs</legend>
          <div className="ed-booking-fields">
            <Blank name="subject" label="Subject" value={supportedSubjects[0]}>
              {supportedSubjects.map(subject => <option key={subject}>{subject}</option>)}
            </Blank>
            <Blank name="grade" label="Class" value="8">
              {grades.map(grade => <option key={grade} value={grade}>Class {grade}</option>)}
            </Blank>
            <Blank name="need" label="Learning need" value="clear_doubts">
              {Object.entries(needLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </Blank>
            <Blank name="area" label="Service area" value={launchServiceArea}><option>{launchServiceArea}</option></Blank>
          </div>
        </fieldset>
        <p className="ed-price-note"><strong>{publicPrice.introductory}</strong> eligible first class <span aria-hidden="true">·</span> <strong>{publicPrice.regular}</strong> regular <span aria-hidden="true">·</span> {publicPrice.minutes} min</p>
        <div className="ed-hero-actions"><BookingEntry placement="hero" /><LoginEntry placement="hero" /></div>
        <p className="ed-small ed-entry-hint">Continue with Google to book a class.</p>
      </div>
      <Image
        src={homeTutoring}
        alt="A tutor and student working through a notebook together at home"
        className="ed-hero-art"
        sizes="(min-width: 83rem) 640px, (min-width: 48rem) 49vw, (min-width: 38rem) 576px, calc(100vw - 32px)"
        fetchPriority="high"
        loading="eager"
      />
    </div>
  </section>;
}
