import { SectionViewTracker } from "@/components/analytics/SectionViewTracker";
import { Icon } from "@/components/design-v2/primitives";
import { debate } from "@/features/learning/options";
import { analyticsEvents } from "@/lib/analytics/events";
import { launchAreaLabel } from "@/lib/constants/serviceArea";
import { supportedSubjects } from "@/lib/constants/subjects";
import { BookingEntry, LoginEntry } from "./editorial-cta";
import { LandingWordmark } from "./LandingWordmark";
import { publicContact, publicPrice } from "./public-content";

const subjects = {
  Maths: "Build confidence with concepts and practise solving problems step by step.",
  Science: "Make sense of ideas through explanations, diagrams and examples.",
  SST: "Connect history, civics and geography with maps, timelines and clear explanations.",
} satisfies Record<(typeof supportedSubjects)[number], string>;

export function TrustStrip() {
  return <section className="ed-trust" aria-label="What Tutorama manages"><div className="ed-wrap ed-trust-grid">
    <div><strong>At your home</strong><p>In-person classes in the supported HSR area.</p></div>
    <div><strong>Matched by Tutorama</strong><p>Tell us what your child needs. We handle tutor pairing.</p></div>
    <div><strong>One class at a time</strong><p>Review the tutor, time and price before checkout.</p></div>
  </div></section>;
}

export function LearningSections() {
  return <>
    <section id="subjects" className="ed-section"><div className="ed-wrap ed-columns">
      <header><p className="ed-index">01 / The subjects</p><h2>Start with what’s <em>holding them up.</em></h2><p>A difficult chapter, a few doubts or practice before an exam.</p></header>
      <ul className="ed-ruled">
        {supportedSubjects.map(subject => <li key={subject}><h3>{subject}</h3><p>{subjects[subject]}</p></li>)}
        <li><h3>{debate}</h3><p>Coming soon. This subject is not currently bookable.</p></li>
      </ul>
    </div></section>
    <section id="how-it-works" className="ed-section ed-white"><div className="ed-wrap ed-columns">
      <header><p className="ed-index">02 / The method</p><h2>From a topic to a home class.</h2><p>Choose the support your child needs and a time that works for your family.</p></header>
      <figure className="ed-timetable">
        <header className="ed-index"><span>CLASS PLANNER</span><span>ILLUSTRATIVE</span></header>
        <ol>
          <li><span className="ed-index">01</span><div><strong>Share the learning need</strong><p>Set up your child’s profile and choose a subject and topics.</p></div></li>
          <li><span className="ed-index">02</span><div><strong>Pick an available time</strong><p>Check availability for your home address in the HSR service area.</p></div></li>
          <li><span className="ed-index">03</span><div><strong>Review the class</strong><p>See the recommended tutor, class time and price before checkout.</p></div></li>
        </ol>
        <figcaption className="ed-index">Fig. 02 / Your schedule depends on available times.</figcaption>
      </figure>
    </div></section>
    <section id="tutor-fit" className="ed-section"><div className="ed-wrap ed-columns">
      <header><p className="ed-index">03 / Tutor fit</p><h2>Chosen for <em>what your child needs.</em></h2><p>Tutorama recommends a tutor based on the class, subject, learning needs and availability you share.</p></header>
      <ul className="ed-ruled">
        <li><h3>Subject fit</h3><p>We look for relevant subject knowledge and the ability to explain problems clearly.</p></li>
        <li><h3>Continuity</h3><p>We aim to keep the tutor relationship consistent when the fit is working.</p></li>
        <li><h3>Help when that changes</h3><p>Contact Tutorama for a fit review or help with a replacement.</p></li>
      </ul>
    </div></section>
    <section id="support" className="ed-section ed-inverted"><div className="ed-wrap ed-columns">
      <header><p className="ed-index">04 / Home visits & support</p><h2>Know who’s coming to teach.</h2><p>See the recommended tutor and the scheduled time before confirming. Tutorama is your contact if you have questions about the class or tutor fit.</p></header>
      <div className="ed-support-sheet">
        <div className="ed-index">PARENT SUPPORT</div>
        <p><Icon name="check" /> Review the tutor and class details before checkout.</p>
        <p><Icon name="check" /> Reach Tutorama for help with a class or tutor fit.</p>
        <ContactLinks />
      </div>
    </div></section>
  </>;
}

export function EditorialPricing() {
  return <section id="pricing" className="ed-section ed-white"><div className="ed-wrap ed-columns">
    <header><p className="ed-index">05 / Pricing</p><h2>Simple, per-class pricing.</h2><p>Every class lasts {publicPrice.minutes} minutes. Tutorama shows the price that applies to your booking before checkout.</p></header>
    <div className="ed-receipt">
      <SectionViewTracker className="ed-view-marker" eventName={analyticsEvents.landingPricingViewed} properties={{ section_name: "pricing" }} />
      <div className="ed-index ed-receipt-label"><span>TUTORAMA / CLASS PRICES</span><span>INR</span></div>
      <dl>
        <div><dt>First class<small>For eligible families</small></dt><dd>{publicPrice.introductory}</dd></div>
        <div><dt>Regular class<small>{publicPrice.minutes} minutes at home</small></dt><dd>{publicPrice.regular}</dd></div>
      </dl>
      <BookingEntry placement="pricing" />
    </div>
  </div></section>;
}

export function ContactLinks({ emailOnly = false }: { emailOnly?: boolean }) {
  return <div className="ed-contacts">
    {!emailOnly && <><a href={`tel:${publicContact.phone}`}>Call Tutorama</a><a href={`https://wa.me/${publicContact.phone.slice(1)}`}>WhatsApp</a></>}
    <a href={`mailto:${publicContact.email}`}>{publicContact.email}</a>
  </div>;
}

export function EditorialClosing() {
  return <>
    <section className="ed-section ed-closing"><div className="ed-wrap">
      <h2>Start with a chapter.</h2><BookingEntry placement="parent_expectations" />
    </div></section>
    <footer className="ed-footer"><div className="ed-wrap ed-footer-inner">
      <div><LandingWordmark /><p>{launchAreaLabel} · Home tutoring</p></div>
      <ContactLinks />
      <div className="ed-footer-links"><LoginEntry placement="footer" /><a href="#top">Back to top ↑</a></div>
    </div></footer>
  </>;
}
