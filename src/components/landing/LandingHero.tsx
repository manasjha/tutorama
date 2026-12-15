import { SectionViewTracker } from "@/components/analytics/SectionViewTracker";
import { Icon } from "@/components/design-v2/primitives";
import type { objectives } from "@/features/booking/model";
import { grades } from "@/features/learning/options";
import { analyticsEvents } from "@/lib/analytics/events";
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
  return <span className="ed-blank"><select aria-label={label} name={name} defaultValue={value}>{children}</select></span>;
}

export function LandingHero() {
  return <section className="ed-hero" aria-labelledby="landing-title">
    <div className="ed-wrap ed-hero-grid">
      <div className="ed-hero-copy">
        <p className="ed-index ed-location"><Icon name="pin" /> Home tutoring in {launchAreaLabel} · Classes {grades[0]}–{grades.at(-1)}</p>
        <h1 id="landing-title">A tutor for the chapter <em>that won’t click.</em></h1>
        <p className="ed-hero-lede">In-person lessons at home, with tutor matching and support managed by Tutorama.</p>
        <fieldset className="ed-exercise">
          <legend className="ed-index">01 / Fill in the blanks</legend>
          <p className="ed-sentence">
            <span>I need help with</span>{" "}
            <Blank name="subject" label="Subject" value={supportedSubjects[0]}>
              {supportedSubjects.map(subject => <option key={subject}>{subject}</option>)}
            </Blank>{" "}
            <span>in</span>{" "}
            <Blank name="grade" label="Class" value="8">
              {grades.map(grade => <option key={grade} value={grade}>Class {grade}</option>)}
            </Blank>{" "}
            <span>to</span>{" "}
            <Blank name="need" label="Learning need" value="clear_doubts">
              {Object.entries(needLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </Blank>{" "}
            <span>at home in</span>{" "}
            <Blank name="area" label="Service area" value={launchServiceArea}><option>{launchServiceArea}</option></Blank>.
          </p>
        </fieldset>
        <p className="ed-price-note"><strong>{publicPrice.introductory}</strong> eligible first class <span aria-hidden="true">·</span> <strong>{publicPrice.regular}</strong> regular <span aria-hidden="true">·</span> {publicPrice.minutes} min</p>
        <div className="ed-hero-actions"><BookingEntry placement="hero" /><LoginEntry placement="hero" /></div>
        <p className="ed-small ed-entry-hint">Continue with Google. Worksheet choices are optional and stay on this page.</p>
      </div>
      <figure className="ed-workbook">
        <SectionViewTracker className="ed-view-marker" eventName={analyticsEvents.landingLearningArtifactsViewed} properties={{ section_name: "learning_artifacts" }} />
        <div className="ed-paper-stack">
          <div className="ed-sheet">
            <header className="ed-index"><span>WORKED EXAMPLE</span><span>CLASS 8 / MATHS</span></header>
            <div className="ed-sheet-body">
              <p className="ed-index ed-blue">Linear equations</p>
              <p className="ed-sheet-question">Find the value of <i>x</i>.</p>
              <div className="ed-equation">
                <span>3<i>x</i> + 4 = 19</span>
                <span>3<i>x</i> = 15 <small>subtract 4</small></span>
                <span><i>x</i> = <b>5</b> <small>divide by 3</small></span>
              </div>
            </div>
            <p className="ed-proof"><Icon name="check" /> Check: 3 × 5 + 4 = 19</p>
          </div>
        </div>
        <figcaption className="ed-index">Fig. 01 / Work through the reason for each step.</figcaption>
      </figure>
    </div>
  </section>;
}
