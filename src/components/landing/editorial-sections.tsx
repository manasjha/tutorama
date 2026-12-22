import { existsSync } from "node:fs";
import Image from "next/image";
import { SubjectCards } from "./LandingHero";
import { SectionViewTracker } from "@/components/analytics/SectionViewTracker";
import { Icon, type IconName } from "@/components/design-v2/primitives";
import { analyticsEvents } from "@/lib/analytics/events";
import { launchAreaLabel } from "@/lib/constants/serviceArea";
import { BookingEntry, LoginEntry } from "./editorial-cta";
import { LandingWordmark } from "./LandingWordmark";
import { publicContact, type LandingPrice } from "./public-content";

type IconItem = { icon: IconName; title: string; description: string };

const matching: IconItem[] = [
  { icon: "book", title: "Subject fit", description: "We match tutors based on your child’s subject and learning needs." },
  {
    icon: "clipboard",
    title: "Before a visit",
    description: "Review the tutor profile and ask us about home-visit arrangements.",
  },
  { icon: "retry", title: "Continuity", description: "Keep a suitable tutor where possible." },
  {
    icon: "message",
    title: "Help with tutor fit",
    description: "Ask Tutorama to review the fit or help with a replacement.",
  },
];

function IconItemContent({ icon, title, description }: IconItem) {
  return (
    <>
      <span className="ed-item-icon">
        <Icon name={icon} />
      </span>
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
    </>
  );
}

const samples = [
  ["lesson-plan", "Before class — Lesson plan"],
  ["learning-report", "After class — Learning report"],
];

export function LearningSections({
  price,
  reports,
  operational,
}: {
  price: LandingPrice;
  reports: boolean;
  operational: boolean;
}) {
  const steps = [
    ["01-choose-and-book", "Choose a chapter & book", "Pick what your child needs help with and schedule a class."],
    reports ? ["02-lesson-plan", "Prepared before class", "The tutor prepares a focused lesson plan with learning objectives and practice questions."]
      : ["review", "Review your tutor", "Check the tutor recommendation and timing before confirming."],
    ["03-learn-at-home", "Learn at home", `A personal, ${price.minutes}-minute session at your home.`],
    [
      "04-learning-report",
      reports ? "Stay informed" : "Booking support",
      reports ? "Receive a learning report with concepts covered, feedback and next steps." : "Contact Tutorama with questions about your class.",
    ],
  ];
  return (
    <>
      <section id="subjects" className="ed-section">
        <div className="ed-wrap ed-section-stack">
          <div><h2>Subjects we teach</h2><p className="mt-2">Classes 6–10 · CBSE &amp; ICSE</p></div>
          <SubjectCards />
        </div>
      </section>
      <section id="how-it-works" className="ed-section">
        <div className="ed-wrap ed-section-stack">
          <h2>How Tutorama works</h2>
          <ol className="lp-grid lp-process">
            {steps.map(([file, title, text]) => (
              <li key={file}>
                {file !== "review" && (reports || file !== "04-learning-report") ? (
                  <Image
                    src={`/illustrations/landing/process/${file}.webp`}
                    width={1536}
                    height={1536}
                    sizes="(min-width:768px) 22vw, 42vw"
                    alt=""
                  />
                ) : (
                  <div className="lp-help">
                    <Icon name="message" />
                  </div>
                )}
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      {operational && samples.every(([name]) => existsSync(`public/illustrations/landing/samples/${name}.webp`)) && (
        <section className="ed-section">
          <div className="ed-wrap ed-section-stack relative">
            <SectionViewTracker
              className="ed-view-marker"
              eventName={analyticsEvents.landingLearningArtifactsViewed}
              properties={{ section_name: "learning_artifacts" }}
            />
            <h2>Before and after every class</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {samples.map(([file, title]) => (
                <figure key={file}>
                  <figcaption>Sample · {title}</figcaption>
                  <Image
                    src={`/illustrations/landing/samples/${file}.webp`}
                    width={1200}
                    height={900}
                    className="w-full h-auto"
                    sizes="(min-width:768px) 45vw, 100vw"
                    alt={title}
                  />
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}
      <section id="tutor-fit" className="ed-section">
        <div className="ed-wrap ed-section-stack">
          <h2>Tutor quality &amp; safety</h2>
          <div className="lp-grid lp-fit">
            {matching.map((item) => (
              <div key={item.title}>
                <IconItemContent {...item} />
              </div>
            ))}
          </div>
          <div id="support">
            <ContactLinks />
          </div>
        </div>
      </section>
    </>
  );
}

export function EditorialPricing({ price, commitment }: { price: LandingPrice; commitment: boolean }) {
  return (
    <section className="ed-section" id="pricing">
      <div className="ed-wrap ed-columns relative">
        <SectionViewTracker
          className="ed-view-marker"
          eventName={analyticsEvents.landingPricingViewed}
          properties={{ section_name: "pricing" }}
        />
        <div>
          <h2>Pay per class</h2>
          <p className="my-3">
            {price.minutes} minutes per class. {commitment && "No monthly commitment."}
          </p>
          <BookingEntry placement="pricing" />
        </div>
        <div className="lp-prices">
          {price.introductory && <div>First class at<strong>{price.introductory}</strong>Once per account</div>}
          <div>
            <strong>{price.regular}</strong>per class{price.introductory && " thereafter"}.
          </div>
        </div>
      </div>
    </section>
  );
}

export function ContactLinks({ emailOnly = false }: { emailOnly?: boolean }) {
  return (
    <div className="ed-contacts">
      {!emailOnly && (
        <>
          <a href={`tel:${publicContact.phone}`}>Call Tutorama</a>
          <a href={`https://wa.me/${publicContact.phone.slice(1)}`}>WhatsApp</a>
        </>
      )}
      <a href={`mailto:${publicContact.email}`}>{publicContact.email}</a>
    </div>
  );
}

export function EditorialClosing({ price }: { price: LandingPrice }) {
  return (
    <>
      <section className="ed-section ed-closing">
        <div className="ed-wrap">
          <div>
            <h2>Ready to choose a chapter?</h2>
            <p>
              One-on-one home tuition · {price.minutes} minutes
            </p>
          </div>
          <BookingEntry placement="closing" />
        </div>
      </section>
      <footer className="ed-footer">
        <div className="ed-wrap ed-footer-inner">
          <div>
            <LandingWordmark />
            <p>Selected apartments in {launchAreaLabel}</p>
          </div>
          <ContactLinks />
          <div className="ed-footer-links">
            <LoginEntry placement="footer" />
            <a href="#top">Back to top ↑</a>
          </div>
        </div>
      </footer>
    </>
  );
}
