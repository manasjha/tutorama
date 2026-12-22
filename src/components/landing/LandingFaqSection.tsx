import { TrackedDetails } from "@/components/analytics/TrackedDetails";

import { publicPrice } from "./public-content";

const faqs = [
  {
    question: "Where is Tutorama currently available?",
    answer:
      "Home classes are available in HSR, Bengaluru.",
  },
  {
    question: "Is this online or offline tutoring?",
    answer:
      "Classes take place in person at your home.",
  },
  {
    question: "Which classes do you support?",
    answer:
      "Classes 6–10.",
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
      "Tutorama recommends a tutor based on your child’s class, subject and learning needs, and who is available.",
  },
  {
    question: "What happens after I sign up?",
    answer:
      "After signing in with Google, new parents set up their child’s profile before booking. Returning parents go to their Tutorama home.",
  },
  {
    question: "What if the tutor fit is not right?",
    answer:
      "Contact Tutorama for a fit review or help with a replacement.",
  },
  {
    question: "How can I contact Tutorama?",
    answer: "Phone/WhatsApp: +91 9650120598. Email: info@tutorama.in.",
  },
];

export function LandingFaqSection() {
  return <section id="faq" className="ed-section"><div className="ed-wrap ed-columns">
    <h2>What parents ask</h2>
    <div className="ed-faq">
      {faqs.map(({question, answer}) => <TrackedDetails key={question} question={question}>
        <summary>{question}<span aria-hidden="true" /></summary><p>{answer}</p>
      </TrackedDetails>)}
    </div>
  </div></section>;
}
