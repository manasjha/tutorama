import { SectionViewTracker } from "@/components/analytics/SectionViewTracker";
import { Icon, type IconName } from "@/components/design-v2/primitives";
import { SubjectIllustration } from "@/components/ui/Illustrations";
import { ClassPlanPreview } from "@/features/classes/ClassPlanPreview";
import { debate } from "@/features/learning/options";
import { analyticsEvents } from "@/lib/analytics/events";
import { launchAreaLabel } from "@/lib/constants/serviceArea";
import { supportedSubjects } from "@/lib/constants/subjects";
import { BookingEntry, LoginEntry } from "./editorial-cta";
import { LandingWordmark } from "./LandingWordmark";
import { publicContact, publicPrice } from "./public-content";

const subjects = {
  Maths: { title: "Mathematics", description: "Concepts and problem-solving" },
  Science: { title: "Science", description: "Understand how things work" },
  SST: { title: "Social Studies", description: "History, civics and geography" },
} satisfies Record<(typeof supportedSubjects)[number], { title: string; description: string }>;

type IconItem = { icon: IconName; title: string; description: string };

const benefits: IconItem[] = [
  { icon: "home", title: "At your home", description: "In-person lessons at your home." },
  { icon: "match", title: "Matched by Tutorama", description: "A tutor recommended for your child’s learning needs." },
  { icon: "calendar", title: "One class at a time", description: "Book a class when you need one." },
];

const steps: IconItem[] = [
  { icon: "book", title: "Choose what to learn", description: "Sign in, set up your child’s profile and pick a subject and topics." },
  { icon: "calendar", title: "Choose a time", description: "Confirm your home address and select an available slot." },
  { icon: "clipboard", title: "Review and book", description: "Check your tutor, class details and price before checkout." },
];

const matching: IconItem[] = [
  { icon: "book", title: "Subject knowledge", description: "Matched to your child’s class, subject and topics." },
  { icon: "clipboard", title: "Clear explanations", description: "A structured approach to the concepts your child needs." },
  { icon: "retry", title: "Continuity", description: "Keep a suitable tutor where possible." },
  { icon: "message", title: "Help with tutor fit", description: "Ask Tutorama to review the fit or help with a replacement." },
];

function IconItemContent({ icon, title, description }: IconItem) {
  return <>
    <span className="ed-item-icon"><Icon name={icon} /></span>
    <div><h3>{title}</h3><p>{description}</p></div>
  </>;
}

export function TrustStrip() {
  return <section className="ed-trust" aria-label="What Tutorama manages">
    <ul className="ed-wrap ed-trust-grid">
      {benefits.map(item => <li key={item.title}><IconItemContent {...item} /></li>)}
    </ul>
  </section>;
}

export function LearningSections() {
  return <>
    <section id="subjects" className="ed-section"><div className="ed-wrap ed-section-stack">
      <h2>Subjects we teach</h2>
      <ul className="ed-subjects">
        {supportedSubjects.map(subject => <li key={subject} className="ed-subject">
          <SubjectIllustration subject={subject} />
          <div><h3>{subjects[subject].title}</h3><p>{subjects[subject].description}</p></div>
        </li>)}
      </ul>
      <p className="ed-small"><strong>{debate}</strong> · Coming soon</p>
    </div></section>
    <section id="how-it-works" className="ed-section ed-white"><div className="ed-wrap ed-section-stack">
      <h2>How Tutorama works</h2>
      <ol className="ed-journey">
        {steps.map(item => <li key={item.title}><IconItemContent {...item} /></li>)}
      </ol>
    </div></section>
    <section id="tutor-fit" className="ed-section"><div className="ed-wrap ed-columns">
      <h2>Chosen for <em>what your child needs</em></h2>
      <ul className="ed-matching">
        {matching.map(item => <li key={item.title}><IconItemContent {...item} /></li>)}
      </ul>
    </div></section>
    <section id="learning-experience" className="ed-section ed-white"><div className="ed-wrap ed-columns ed-learning">
      <SectionViewTracker className="ed-view-marker" eventName={analyticsEvents.landingLearningArtifactsViewed} properties={{ section_name: "learning_artifacts" }} />
      <h2>Get ready for the class</h2>
      <div className="ed-receipt ed-plan">
        <p className="ed-small">Example class plan</p>
        <ClassPlanPreview />
        <p>Have your textbook and questions ready. You can bring practice problems or reading you want to discuss.</p>
      </div>
    </div></section>
    <section id="support" className="ed-section ed-support"><div className="ed-wrap ed-columns">
      <h2>Home visits and support</h2>
      <div className="ed-support-sheet">
        <p><Icon name="home" /> See the tutor and visit time before you confirm.</p>
        <p><Icon name="message" /> Contact Tutorama with questions about your class.</p>
        <ContactLinks />
      </div>
    </div></section>
  </>;
}

export function EditorialPricing() {
  return <section id="pricing" className="ed-section ed-white"><div className="ed-wrap ed-columns">
    <header><h2>Pay per class</h2><p>Each home class is {publicPrice.minutes} minutes. See your price before checkout.</p></header>
    <div className="ed-receipt">
      <SectionViewTracker className="ed-view-marker" eventName={analyticsEvents.landingPricingViewed} properties={{ section_name: "pricing" }} />
      <dl>
        <div><dt>First class<small>For eligible families</small></dt><dd>{publicPrice.introductory}</dd></div>
        <div><dt>Regular class</dt><dd>{publicPrice.regular}</dd></div>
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
      <h2>Start with a chapter</h2><BookingEntry placement="parent_expectations" />
    </div></section>
    <footer className="ed-footer"><div className="ed-wrap ed-footer-inner">
      <div><LandingWordmark /><p>{launchAreaLabel} · Home tutoring</p></div>
      <ContactLinks />
      <div className="ed-footer-links"><LoginEntry placement="footer" /><a href="#top">Back to top ↑</a></div>
    </div></footer>
  </>;
}
