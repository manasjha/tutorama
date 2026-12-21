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
  { icon: "book", title: "Subject knowledge", description: "Matched to your child’s class, subject and topics." },
  {
    icon: "clipboard",
    title: "Clear explanations",
    description: "A structured approach to the concepts your child needs.",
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
    ["01-choose-chapter", "Choose what to learn", "Pick a chapter and tell us your child’s learning goal."],
    ["02-book-class", "Book your class", "Choose a time, review the recommended tutor and confirm."],
    ["03-learn-at-home", "Learn at home", `Your tutor visits for a personal, ${price.minutes}-minute class.`],
    [
      "04-learning-report",
      "Stay informed",
      reports ? "Receive a learning report after class." : "Contact Tutorama with questions about your class.",
    ],
  ];
  return (
    <>
      <section id="subjects" className="ed-section">
        <div className="ed-wrap ed-section-stack">
          <h2>Subjects we teach</h2>
          <SubjectCards />
        </div>
      </section>
      <section id="how-it-works" className="ed-section">
        <div className="ed-wrap ed-section-stack">
          <h2>How Tutorama works</h2>
          <ol className="lp-grid lp-process">
            {steps.map(([file, title, text]) => (
              <li key={file}>
                {reports || file !== "04-learning-report" ? (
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
          <h2>Chosen for what your child needs</h2>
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
          <div>
            First class<strong>{price.introductory}</strong>For eligible families
          </div>
          <div>
            Regular class<strong>{price.regular}</strong>Per class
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
            <h2>Book your first class</h2>
            <p>
              {price.introductory} for eligible families · {price.regular} regular
            </p>
          </div>
          <BookingEntry placement="closing" />
        </div>
      </section>
      <footer className="ed-footer">
        <div className="ed-wrap ed-footer-inner">
          <div>
            <LandingWordmark />
            <p>{launchAreaLabel} · Home tutoring</p>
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
