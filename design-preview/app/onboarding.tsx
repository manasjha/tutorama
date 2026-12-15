"use client";

import { useRef, useState, type FormEvent } from "react";
import { Action, ActionBar, Choice, Document, Notice, SelectField, StepHeader, TextArea, TextField } from "@/components/design-v2/primitives";
import { boards, grades, expertise, goals } from "@/features/learning/options";
import { supportedSubjects } from "@/lib/constants/subjects";
import { longName } from "./fixtures";

const steps = ["Student details", "Learning preferences", "Review"] as const;
type Errors = Partial<Record<"name" | "grade" | "board" | "subject" | "goal", string>>;

export function Onboarding({ scenario, complete }: { scenario: string; complete: () => void }) {
  const [step, setStep] = useState(scenario === "preferences" ? 1 : 0);
  const [name, setName] = useState(scenario === "long" ? longName : scenario === "preferences" ? "Mira Rao" : "");
  const [grade, setGrade] = useState(scenario === "normal" ? "" : "8");
  const [board, setBoard] = useState(scenario === "normal" ? "" : "CBSE");
  const [subjects, setSubjects] = useState<string[]>(scenario === "preferences" ? ["Maths"] : []);
  const [confidence, setConfidence] = useState<Record<string, string>>({});
  const [goal, setGoal] = useState("");
  const [context, setContext] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const title = useRef<HTMLHeadingElement>(null);

  function move(next: number) {
    setErrors({});
    setStep(next);
    requestAnimationFrame(() => title.current?.focus());
  }

  function toggle(subject: string, checked: boolean) {
    setSubjects(current => checked ? [...current, subject] : current.filter(value => value !== subject));
  }

  function proceed(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: Errors = {};
    if (step === 0) {
      if (!name.trim()) nextErrors.name = "Enter the student’s name.";
      if (!grade) nextErrors.grade = "Select a class.";
      if (!board) nextErrors.board = "Select a school board.";
    }
    if (step === 1) {
      if (!subjects.length) nextErrors.subject = "Choose at least one subject.";
      if (!goal) nextErrors.goal = "Choose a learning goal.";
    }
    const first = Object.keys(nextErrors)[0];
    if (first) {
      setErrors(nextErrors);
      requestAnimationFrame(() => document.getElementById("setup-" + first)?.focus());
      return;
    }
    if (step === 2) { complete(); return; }
    move(step + 1);
  }

  return <section className="layout flow-grid">
    <header className="flow-intro">
      <StepHeader steps={steps} current={step} />
      <h1 ref={title} tabIndex={-1}>{["Tell us about your child.", "What should we focus on?", "Review the learning profile."][step]}</h1>
      <p>{["We’ll use their class and board to show the right topics.", "Start with the subjects and goal that matter most.", "Check these details before opening the parent home."][step]}</p>
    </header>
    <form className="flow-panel" onSubmit={proceed} noValidate>
      <Document title={steps[step]} label={step === 2 ? "Learning profile" : "Student setup"}>
        <div className="field-stack">
          {step === 0 && <>
            <TextField id="setup-name" autoComplete="off" label="Student name" value={name} onChange={event => setName(event.target.value)}
              error={errors.name} placeholder="e.g. Mira Rao" required />
            <div className="field-columns">
              <SelectField id="setup-grade" label="Class" value={grade} onChange={event => setGrade(event.target.value)} error={errors.grade} required>
                <option value="">Select class</option>{grades.map(value => <option value={value} key={value}>Class {value}</option>)}
              </SelectField>
              <SelectField id="setup-board" label="School board" value={board} onChange={event => setBoard(event.target.value)} error={errors.board} required>
                <option value="">Select board</option>{boards.map(value => <option value={value} key={value}>{value}</option>)}
              </SelectField>
            </div>
          </>}
          {step === 1 && <>
            <fieldset aria-describedby={errors.subject ? "setup-subject-error" : undefined}>
              <legend>Preferred subjects</legend>
              <div className="choice-wrap">{supportedSubjects.map((value, index) => <Choice key={value} id={index === 0 ? "setup-subject" : undefined}
                label={value} checked={subjects.includes(value)} onChange={event => toggle(value, event.target.checked)} />)}</div>
              {errors.subject && <p className="plain-error" id="setup-subject-error">{errors.subject}</p>}
            </fieldset>
            {subjects.map(value => <SelectField key={value} label={value + " confidence"} value={confidence[value] ?? "grade_level"}
              onChange={event => setConfidence({...confidence, [value]: event.target.value})}>
              {Object.entries(expertise).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
            </SelectField>)}
            <SelectField id="setup-goal" label="Learning goal" value={goal} error={errors.goal} required onChange={event => setGoal(event.target.value)}>
              <option value="">Select a goal</option>{goals.map(value => <option key={value}>{value}</option>)}
            </SelectField>
            <details className="disclosure"><summary>Add learning context (optional)</summary><TextArea label="What would help your child?" value={context} onChange={event => setContext(event.target.value)} /></details>
          </>}
          {step === 2 && <>
            <dl className="setup-summary">
              <div><dt>Student</dt><dd>{name}</dd></div><div><dt>Class and board</dt><dd>Class {grade} · {board}</dd></div>
              <div><dt>Subjects</dt><dd>{subjects.join(", ")}</dd></div><div><dt>Learning goal</dt><dd>{goal}</dd></div>
              {context && <div><dt>Learning context</dt><dd>{context}</dd></div>}
            </dl>
            <Notice title="Ready for the first class">You can review the first-class offer from Home.</Notice>
          </>}
        </div>
      </Document>
      <ActionBar>
        {step > 0 && <Action look="text" icon="back" onClick={() => move(step - 1)}>Back</Action>}
        <Action type="submit" icon="arrow">{step === 2 ? "Open parent home" : "Continue"}</Action>
      </ActionBar>
    </form>
  </section>;
}
