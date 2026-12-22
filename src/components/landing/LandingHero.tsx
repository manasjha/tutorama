"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/design-v2/primitives";
import { clearIntent, report, saveIntent, type Selection } from "@/features/booking/landing-intent";
import { grades, boards } from "@/features/learning/options";
import { analyticsEvents as events } from "@/lib/analytics/events";
import { apartments } from "@/lib/constants/serviceArea";
import { supportedSubjects } from "@/lib/constants/subjects";
import { publicRoutes } from "@/lib/constants/routes";
import { Carousel } from "./Carousel";
import { publicContact, type LandingPrice } from "./public-content";
import { chapters } from "./catalog";

const subjects = {
  Maths: ["mathematics", "Mathematics", "Number systems, algebra, geometry, mensuration and problem-solving."],
  Science: ["science", "Science", "Physics, chemistry and biology, with concepts explained step by step."],
  SST: ["social-studies", "Social Studies", "History, geography and civics, with focus on understanding and revision."],
};
const titles = { subject: "subject", grade: "class", board: "board", apartment: "apartment" };
type Field = keyof typeof titles;

function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={ref} className="lp-sheet" aria-label={title} onCancel={close}
    onClick={e => { if (e.target === ref.current) close(); }}>
    <div>
      <header><h3>{title}</h3><button type="button" aria-label="Close" onClick={close}>✕</button></header>
      {children}
    </div>
  </dialog>;
}

export function LandingHero({ price, reports, offer, commitment, active }: {
  price: LandingPrice; reports: boolean; offer: boolean | null; commitment: boolean; active: string[];
}) {
  const [values, setValues] = useState<Selection>({ subject: "", grade: "", board: "", goal: "" });
  const [field, setField] = useState<Field>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const started = useRef(false);
  const outside = values.apartment === "other";
  const options = {
    subject: supportedSubjects.map(id => ({ id, name: subjects[id][1] })),
    grade: grades.map(id => ({ id, name: "Class " + id })),
    board: boards.map(id => ({ id, name: id })),
    apartment: [...apartments.filter(a => active.includes(a.id)), { id: "other", name: "My apartment isn't listed" }],
  };
  const label = offer ? `Book your first class at ${price.introductory}` : offer === false ? `Book a class at ${price.regular}` : "Book a class";

  function blank(key: Field) {
    const value = options[key].find(item => item.id === values[key])?.name;
    return <button type="button" id={"hero-" + key} disabled={busy} aria-haspopup="dialog"
      aria-label={value ? titles[key] + ", " + value : "Choose " + titles[key]}
      onClick={() => setField(key)}>{value ?? "Choose " + titles[key]} <span aria-hidden="true">⌄</span></button>;
  }

  function select(key: Field, value: string) {
    if (!started.current) report(events.landingBookingFormStarted);
    started.current = true;
    if (key === "subject") report(events.landingSubjectSelected, { subject: value, source: "hero" });
    report(events.landingBookingFieldSelected, { field: key, value });
    if (value === "other") {
      clearIntent();
      report(events.landingOutOfAreaSelected);
    }
    setValues(old => ({ ...old, [key]: value }));
    setError("");
    setField(undefined);
  }

  function fail(reason: string, message: string) {
    setBusy(false);
    setError(message);
    report(events.landingBookingFormFailed, { reason });
  }

  useEffect(() => {
    const reset = () => setBusy(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  return <section className="ed-wrap lp-hero" aria-labelledby="landing-title">
    <Carousel reports={reports} offer={!!offer && commitment && price.introductory === "₹199"} />
    <form id="booking" onSubmit={async e => {
      e.preventDefault();
      if (busy) return;
      if (outside) {
        if (!name.trim()) return fail("missing_name", "Enter your apartment name.");
        report(events.landingAvailabilityRequested, { channel: "whatsapp_link" });
        location.assign("https://wa.me/" + publicContact.phone.slice(1) + "?text=" +
          encodeURIComponent("Hi Tutorama, can you offer home tuition at " + name.trim() + "?"));
        return;
      }
      report(events.landingPrimaryCtaClicked, { cta_location: "hero", cta_text: label });
      const missing = (Object.keys(titles) as Field[]).find(key => !values[key]);
      if (missing) {
        document.getElementById("hero-" + missing)?.focus();
        return fail("missing_" + missing, "Choose " + titles[missing] + " to continue.");
      }
      setBusy(true);
      setError("");
      const list = await chapters(values.subject, values.grade, values.board).catch(() => null);
      if (!list) return fail("catalog", "We couldn’t check chapters. Please try again or contact support.");
      if (!list.length) return fail("unsupported", "No chapters available. Change the subject, class or board.");
      if (!saveIntent(values)) return fail("storage", "Couldn’t save your choices. Enable site storage and retry.");
      report(events.landingBookingFormSubmitted, { subject: values.subject, apartment: values.apartment! });
      location.assign(publicRoutes.login);
    }}>
      <h1 id="landing-title">Personal, one-on-one <em>home tuition.</em></h1>
      <p className="lp-meta">Selected apartment communities in HSR Layout, Bengaluru.</p>
      <p className="lp-instruction">Fill in the blanks to book a class.</p>
      <p className="lp-sentence">I need a tutor for {blank("subject")} in {blank("grade")}, following the {blank("board")} curriculum, at home in {blank("apartment")}.</p>
      {outside && <div className="grid gap-2 mb-3">
        <p>We’re starting with selected apartment communities. Tell us where you live and we’ll let you know if we can serve your area.</p>
        <label>Apartment name<input required maxLength={100} value={name} onChange={e => setName(e.target.value)} /></label>
        <small>WhatsApp will open with a draft. Send it there to request availability.</small>
        <button type="button" className="ed-text-link" onClick={() => { setField("apartment"); setError(""); }}>Change apartment</button>
      </div>}
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={busy} className="ed-button">
        {outside ? "Request availability" : busy ? "Continuing…" : label}<Icon name="arrow" />
      </button>
      {!outside && <p className="lp-note">{offer !== false && price.introductory && <>{price.introductory} for your first class, once per account. </>}
        {price.regular}{offer !== false && price.introductory ? " thereafter" : ""} · {price.minutes} minutes per class.</p>}
    </form>
    {field && <Sheet title={"Choose " + titles[field]} close={() => setField(undefined)}>
      <div className="lp-options">{options[field].map(item =>
        <button key={item.id} aria-pressed={values[field] === item.id} onClick={() => select(field, item.id)}>
          {item.name}{values[field] === item.id && <span aria-hidden="true">✓</span>}
        </button>)}</div>
    </Sheet>}
  </section>;
}

function Explorer({ subject, close }: { subject: keyof typeof subjects; close: () => void }) {
  const [grade, setGrade] = useState("");
  const [board, setBoard] = useState("");
  const [result, setResult] = useState<Awaited<ReturnType<typeof chapters>>>();
  const request = useRef(0);
  async function load(g: string, b: string) {
    setGrade(g);
    setBoard(b);
    report(events.landingCurriculumFilterChanged, { grade: g, board: b, subject });
    if (!g || !b) return;
    const id = ++request.current;
    setResult(undefined);
    const list = await chapters(subject, g, b).catch(() => null);
    if (request.current === id) setResult(list);
  }
  return <Sheet title={subjects[subject][1]} close={close}>
    <fieldset><legend>Class</legend>{grades.map(g =>
      <button key={g} aria-pressed={grade === g} onClick={() => load(g, board)}>{g}</button>)}</fieldset>
    <fieldset><legend>Board</legend>{boards.map(b =>
      <button key={b} aria-pressed={board === b} onClick={() => load(grade, b)}>{b}</button>)}</fieldset>
    <div className="lp-chapters" aria-live="polite" tabIndex={0}>
      {!grade || !board ? "Choose a class and board to see chapters." : result === undefined ? "Loading chapters…" :
        result === null ? <>Couldn’t load chapters. <button onClick={() => load(grade, board)}>Retry</button></> :
        !result.length ? "No published chapters for this combination." :
        <ol>{result.map((row, i) => <li key={i}>{board === "ICSE" && subject !== "Maths" && <strong>{row.subject} · </strong>}{row.title}</li>)}</ol>}
    </div>
    <button className="ed-button" onClick={() => {
      report(events.landingCurriculumBookClicked, { subject });
      close();
      requestAnimationFrame(() => {
        document.getElementById("booking")?.scrollIntoView({ block: "center" });
        document.getElementById("hero-subject")?.focus({ preventScroll: true });
      });
    }}>Book a class</button>
  </Sheet>;
}

export function SubjectCards() {
  const [selected, setSelected] = useState<keyof typeof subjects>();
  return <div className="lp-subjects">
    {supportedSubjects.map(subject => {
      const [file, label, text] = subjects[subject];
      return <article key={subject}>
        <Image src={`/illustrations/landing/subjects/${file}.webp`} width={1536} height={1152}
          sizes="(min-width: 768px) 30vw, 140px" alt="" />
        <span><strong>{label}</strong>{text}
          <button aria-haspopup="dialog" onClick={() => {
            report(events.landingCurriculumOpened, { subject });
            setSelected(subject);
          }}>Explore chapters</button>
        </span>
      </article>;
    })}
    {selected && <Explorer subject={selected} close={() => setSelected(undefined)} />}
  </div>;
}
