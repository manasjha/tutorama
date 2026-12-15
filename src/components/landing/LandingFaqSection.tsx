import { TrackedDetails } from "@/components/analytics/TrackedDetails";

import { publicPrice } from "./public-content";

const faqs = [
  {
    question: "Where is Tutorama currently available?",
    answer:
      "Tutorama is currently live in HSR, Bengaluru. We are starting locally so tutor pairing and class support stay dependable.",
  },
  {
    question: "Is this online or offline tutoring?",
    answer:
      "Tutorama is offline home tutoring only. Classes happen at the student's home in the supported service area.",
  },
  {
    question: "Which classes do you support?",
    answer:
      "We currently support Classes 6-10 for parent-led home tutoring needs.",
  },
  {
    question: "Which subjects do you support?",
    answer:
      "Maths, Science and SST are available. Debate & Communication Skills is coming soon.",
  },
  {
    question: "How much does it cost?",
    answer:
      `The first class is ${publicPrice.introductory} for eligible families. Regular classes are ${publicPrice.regular}. Each class runs for ${publicPrice.minutes} minutes.`,
  },
  {
    question: "How does tutor pairing work?",
    answer:
      "We do not ask parents to browse tutor profiles and guess. Tutorama understands the child's class, subject, topic needs, learning style, and continuity needs before helping pair the right tutor.",
  },
  {
    question: "What happens after I sign up?",
    answer:
      "After signing in with Google, new parents set up their child’s profile before booking. Returning parents go to their Tutorama home.",
  },
  {
    question: "What if the tutor fit is not right?",
    answer:
      "Tell the Tutorama team. We support parents with fit review and replacement support while aiming for continuity where the tutor relationship is working.",
  },
  {
    question: "How can I contact Tutorama?",
    answer: "Phone/WhatsApp: +91 9650120598. Email: info@tutorama.in.",
  },
];

export function LandingFaqSection() {
  return <section id="faq" className="ed-section"><div className="ed-wrap ed-columns">
    <header><p className="ed-index">06 / Questions</p><h2>What parents ask.</h2></header>
    <div className="ed-faq">
      {faqs.map(({question, answer}) => <TrackedDetails key={question} question={question}>
        <summary>{question}<span aria-hidden="true" /></summary><p>{answer}</p>
      </TrackedDetails>)}
    </div>
  </div></section>;
}
