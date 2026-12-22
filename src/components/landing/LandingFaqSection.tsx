import { TrackedDetails } from "@/components/analytics/TrackedDetails";

import type { LandingPrice } from "./public-content";

export function LandingFaqSection({ price }: { price: LandingPrice }) {
  const faqs = [
    {
      question: "Where is Tutorama currently available?",
      answer: "We serve selected apartments in HSR Layout, Bengaluru. Choose your community above. We check your full address before booking.",
    },
    {
      question: "What if my apartment isn’t listed?",
      answer: "Choose “My apartment isn't listed”, enter the name and send the prepared WhatsApp message to request availability. No payment is needed.",
    },
    {
      question: "Which classes and boards do you support?",
      answer: "Classes 6–10 for CBSE and ICSE.",
    },
    {
      question: "Which subjects do you support?",
      answer: "Mathematics, Science and Social Studies.",
    },
    {
      question: "How much does it cost?",
      answer: `${price.introductory ? "The first class is " + price.introductory + ", once per parent account. " : ""}Regular classes are ${price.regular}. Each class runs for ${price.minutes} minutes.`,
    },
    {
      question: "Can I book just one chapter?",
      answer: "Yes. Select the chapter and learning goal during booking. Review the estimate and schedule a one-on-one class at home.",
    },
    {
      question: "How does tutor pairing work?",
      answer:
        "Tutorama recommends a tutor based on your child’s class, subject and learning needs, and who is available.",
    },
    {
      question: "What happens after I sign up?",
      answer:
        "After signing in with Google, new parents set up their child’s profile before booking. If you start a booking here, you can continue it after sign-in.",
    },
    {
      question: "What if the tutor fit is not right?",
      answer: "Contact Tutorama for a fit review or help with a replacement.",
    },
    {
      question: "How can I contact Tutorama?",
      answer: "Phone/WhatsApp: +91 9650120598. Email: info@tutorama.in.",
    },
  ];

  return (
    <section id="faq" className="ed-section">
      <div className="ed-wrap ed-columns">
        <h2>What parents ask</h2>
        <div className="ed-faq">
          {faqs.map(({ question, answer }) => (
            <TrackedDetails key={question} question={question}>
              <summary>
                {question}
                <span aria-hidden="true" />
              </summary>
              <p>{answer}</p>
            </TrackedDetails>
          ))}
        </div>
      </div>
    </section>
  );
}
