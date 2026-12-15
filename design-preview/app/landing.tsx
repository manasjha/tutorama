import { Action, Icon } from "@/components/design-v2/primitives";
import { supportedSubjects } from "@/lib/constants/subjects";
import { launchAreaLabel } from "@/lib/constants/serviceArea";
import { grades } from "@/features/learning/options";
import { introductoryQuote } from "./fixtures";

function WorkedExample() {
  return <figure className="lesson-figure">
    <div className="lesson-paper">
      <header><span>THE TUTORAMA LESSON</span><span>CLASS 8 / MATHS</span></header>
      <div className="lesson-body">
        <p className="lesson-kicker">Linear equations</p>
        <p className="lesson-question">How do we find <i>x</i>?</p>
        <div className="lesson-math" role="img" aria-label="Three x plus seven equals twenty-two. Subtract seven from both sides. Three x equals fifteen, so x equals five.">
          <div aria-hidden="true"><span>3<i>x</i> + 7</span><span>=</span><span>22</span></div>
          <div aria-hidden="true"><span>3<i>x</i></span><span>=</span><span>15</span></div>
          <div aria-hidden="true"><span><i>x</i></span><span>=</span><span className="lesson-answer">5</span></div>
        </div>
        <aside className="lesson-note"><Icon name="back" /> Subtract 7<br />from both sides.</aside>
      </div>
      <figcaption><Icon name="check" /> Understand the step. Then solve the next one.</figcaption>
    </div>
  </figure>;
}

export function Landing({ start }: { start: () => void }) {
  return <div className="landing">
    <section className="landing-hero">
      <div className="layout landing-grid">
        <div className="landing-copy">
          <p className="landing-location"><Icon name="pin" /> {launchAreaLabel}</p>
          <h1>Home tutoring.<br /><em>One class at a time.</em></h1>
          <p className="hero-lede">Tell us what your child needs help with. We’ll recommend a tutor for an in-person class at home.</p>
          <p className="landing-subjects">Classes {grades[0]}–{grades.at(-1)} <span aria-hidden="true">·</span> {supportedSubjects.join(", ")}</p>
          <dl className="hero-prices">
            <div><dt>First class</dt><dd>{introductoryQuote.first}<span> / eligible families</span></dd></div>
            <div><dt>Regular class</dt><dd>{introductoryQuote.regular}<span> / {introductoryQuote.duration}</span></dd></div>
          </dl>
          <p className="v2-small landing-price-note">Every class is 50 minutes.</p>
          <Action onClick={start} icon="arrow">Get started</Action>
        </div>
        <WorkedExample />
      </div>
    </section>
    <section className="layout landing-method" aria-labelledby="how-works">
      <h2 id="how-works">How your first class works</h2>
      <ol>
        <li><span aria-hidden="true">01</span><div><strong>Choose what to work on</strong><p>Tell us the class, subject and topics your child wants help with.</p></div></li>
        <li><span aria-hidden="true">02</span><div><strong>Choose a time</strong><p>Check available times for your home address in HSR Layout.</p></div></li>
        <li><span aria-hidden="true">03</span><div><strong>Review your tutor and class</strong><p>See your recommended tutor, class time and price together before checkout.</p></div></li>
      </ol>
    </section>
  </div>;
}
