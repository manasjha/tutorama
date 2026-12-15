import { Action, AppointmentHeader, Document, Empty, Notice, RuledList, Status, TutorEvidence } from "@/components/design-v2/primitives";
import { classPresentation, exampleStudent, introductoryQuote as quote, longName, nextClass, pastClasses, type ClassRecord } from "./fixtures";

function ClassStatus({ status }: Pick<ClassRecord, "status">) {
  const display = classPresentation[status];
  return <Status tone={display?.tone}>{display?.label ?? "Scheduled"}</Status>;
}

export function Dashboard({ scenario, book }: { scenario: string; book: () => void }) {
  const first = scenario === "first" || scenario === "no-history";
  const awaiting = scenario === "pending";
  const history = scenario !== "no-history" && !first;
  return <section className="layout dashboard">
    <header className="dashboard-title">
      <div>
        <p className="v2-meta">Parent home</p>
        <h1>{scenario === "long" ? longName : exampleStudent}’s Tutorama</h1>
        <p className="v2-small">Class 8 · CBSE · HSR Layout</p>
      </div>
      {!first && <Action look="secondary" icon="arrow" onClick={book}>Book another class</Action>}
    </header>
    <div className="dashboard-grid">
      {first ? <Document title="Start with one home class." label="First-class offer" className="first-class">
        <div className="offer-price v2-tabular">{quote.first}<span> / {quote.duration}</span></div>
        <p>Choose the topics your child needs help with. Review the class time and recommended tutor before checkout.</p>
        <p className="v2-small">For eligible families. Regular classes are {quote.regular} for 50 minutes.</p>
        <Action icon="arrow" onClick={book}>Book the first class</Action>
      </Document> : <Document title="Your next class" label="Upcoming">
        <div className="field-stack">
          <AppointmentHeader subject={nextClass.subject} date={nextClass.date} time={nextClass.time}
            status={<ClassStatus status={awaiting ? "tutor_assignment_pending" : nextClass.status} />} />
          <p>{nextClass.topic}</p>
          {awaiting || !nextClass.tutor ? <Notice tone="warning" title="Tutor matching is in progress">Tutor details will appear here after assignment.</Notice>
            : <TutorEvidence name={nextClass.tutor} detail="Sample tutor · HSR Layout home visit" />}
        </div>
      </Document>}
      <Document title="Class history">
        {history ? <RuledList className="history-list">{pastClasses.map(record => <li key={record.date}>
          <div><strong>{record.topic}</strong><p className="v2-small">{record.subject} · {record.date} · {record.time}</p></div>
          <ClassStatus status={record.status} />
        </li>)}</RuledList> : <Empty title="No past classes">Completed classes will appear here.</Empty>}
      </Document>
    </div>
  </section>;
}
