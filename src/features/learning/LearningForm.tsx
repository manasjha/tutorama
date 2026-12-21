"use client";

import { bookingSubject, readIntent } from "../booking/landing-intent";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { Action } from "@/components/design-v2/primitives";
import { Task, TaskActions, useTaskStep } from "@/components/design-v2/task";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { appRoutes, publicRoutes } from "@/lib/constants/routes";
import { adaptPreferences, curriculumSubjects, type SubjectCatalogue } from "./catalogue";
import { saveLearningInput } from "./actions";
import { recordLearningEvent } from "./record-event";
import { LearningFields, LearningSummary, stepTitles } from "./LearningFields";
import { validateStep, type LearningInput, type Step } from "./options";
import { LearningView } from "./Tracking";

const stages = ["Student", "Subjects", "Goals"] as const;
type Panel = Step | `subject:${number}`;

export function LearningForm({ initial, resumeStep, resumed, catalogue, correction, editing = false, editSection, onCancel, onSaved }: {
  initial: LearningInput; resumeStep: Step; resumed?: boolean; editing?: boolean;
  catalogue: SubjectCatalogue; correction?: boolean;
  editSection?: "basics" | "preferences";
  onCancel?: () => void; onSaved?: (input: LearningInput) => void;
}) {
  const [input, setInput] = useState(initial);
  const [booking, setBooking] = useState(false);
  useEffect(() => {
    if (editing) return;
    const intent = readIntent();
    if (!intent) return;
    const timer = setTimeout(() => {
      setBooking(true);
      if (resumed) return;
      setInput(current => {
        if (current !== initial) return current;
        const grade = current.grade || intent.grade;
        const board = current.board || intent.board;
        const subject = bookingSubject(intent.subject, curriculumSubjects(catalogue, board, grade));
        return { ...current, grade, board, subjects: current.subjects.length || !subject ? current.subjects
          : [{ subject, current_expertise: "", desired_challenge: "" }] };
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [editing, resumed, initial, catalogue]);
  const panels = useMemo<Panel[]>(() => [1, 2, ...input.subjects.map((_, index) => `subject:${index}` as const), 3], [input.subjects]);
  const [panel, setPanel] = useTaskStep<Panel>(resumeStep, panels);
  const step = typeof panel === "number" ? panel : 2;
  const subjectIndex = typeof panel === "string" ? Number(panel.slice("subject:".length)) : -1;
  const [savedInput, setSavedInput] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [invalidStep, setInvalidStep] = useState<Step | null>(null);
  const errorNotice = useRef<HTMLParagraphElement>(null);
  const saving = useRef(false);
  const completed = useRef(false);

  function move(next: Panel, replace = false) {
    setPanel(next, replace);
    setError("");
    setInvalidStep(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving.current) return;
    if (!editing && step === 2 && input.subjects.length) {
      if (subjectIndex === -1) {
        move("subject:0");
        return;
      }
      const preference = input.subjects[subjectIndex];
      if (preference?.current_expertise && preference?.desired_challenge && subjectIndex < input.subjects.length - 1) {
        move(`subject:${subjectIndex + 1}`);
        return;
      }
    }
    saving.current = true;
    setPending(true);
    setError("");
    setInvalidStep(null);
    let navigating = false;
    try {
      const result = await saveLearningInput(editing ? "edit" : step, input);
      if (result.status === "error") {
        const invalid = (editing ? [1, 2, 3] as const : [step]).find(field => validateStep(input, field, available));
        if (!editing && invalid === 2) {
          const index = input.subjects.findIndex(preference => !preference.current_expertise || !preference.desired_challenge);
          if (index !== subjectIndex) setPanel(index === -1 ? 2 : `subject:${index}`, true);
        }
        setInvalidStep(invalid ?? null);
        setError(result.message);
        requestAnimationFrame(() => {
          const invalidControl = errorNotice.current?.previousElementSibling?.querySelector<HTMLElement>('[aria-invalid="true"]');
          if (invalidControl) invalidControl.focus();
          else errorNotice.current?.focus();
        });
      } else if (result.status === "completed") {
        // A fresh request reads the committed profile and rebuilds the authenticated shell.
        completed.current = true;
        navigating = true;
        window.location.replace(readIntent() ? appRoutes.scheduleClass : `${appRoutes.dashboard}#first-class-offer`);
      } else if (editing) {
        onSaved?.(input);
      } else if (step < 3) {
        setSavedInput(current => step === 1
          ? { ...current, student_name: input.student_name, grade: input.grade, board: input.board }
          : { ...current, subjects: input.subjects });
        move((step + 1) as Step);
      }
    } catch {
      setError(!editing && step === 3
        ? "We couldn’t confirm your setup. Your answers are still here. Select Go to Home to try again."
        : "We couldn’t confirm the save. Your changes are still here. Please try again.");
    } finally {
      if (!navigating) {
        saving.current = false;
        setPending(false);
      }
    }
  }

  const loadingText = editing ? "Saving changes…" : step === 3 ? "Setting up…" : "Saving progress…";

  const available = curriculumSubjects(catalogue, input.board, input.grade);
  function changeInput(next: LearningInput) {
    setError("");
    setInvalidStep(null);
    const hasChangedCurriculum = next.board !== input.board || next.grade !== input.grade;
    setInput(hasChangedCurriculum ? {
      ...next,
      subjects: adaptPreferences(
        [...next.subjects, ...initial.subjects.filter((item) => !next.subjects.some((selected) => selected.subject === item.subject))],
        curriculumSubjects(catalogue, next.board, next.grade),
      ),
    } : next);
  }
  const curriculumChanged = input.grade !== initial.grade || input.board !== initial.board;
  const fields = !editing ? [step] : editSection === "basics" && !curriculumChanged && invalidStep !== 2
    ? [1] as const : editSection === "preferences" && invalidStep !== 1 ? [2, 3] as const : [1, 2, 3] as const;
  const subject = step === 2 ? input.subjects[subjectIndex]?.subject : undefined;
  const dirty = JSON.stringify(input) !== JSON.stringify(savedInput);
  const questions = ["Who are we setting up?", "Which subjects need support?", "What would you like to work toward?"];
  const form = (
    <form className={editing ? "grid min-w-0 gap-4" : "v2-task-form"} onSubmit={submit} noValidate aria-busy={pending} aria-describedby={error ? "learning-error" : undefined}>
      <fieldset disabled={pending} className={editing ? "grid min-w-0 gap-6" : "v2-task-action-content grid min-w-0 content-start gap-5"}>
        {fields.map((field) => (
          <section className="grid min-w-0 gap-3" key={field}>
            {editing && <h2 className="font-heading text-xl font-semibold">{stepTitles[field - 1]}</h2>}
            <LearningFields step={field} input={input} change={changeInput} subjects={available} error={invalidStep === field ? error : undefined}
              focused={editing ? undefined : { subject }}
              subjectSelected={editing ? undefined : (name) => { void recordLearningEvent("onboarding_subject_selected", appRoutes.onboarding, name); }} />
          </section>
        ))}
        {!editing && step === 3 && <details className="parent-details">
          <summary>Review the learning profile</summary>
          <LearningSummary input={input} />
        </details>}
      </fieldset>
      {error && <p ref={errorNotice} tabIndex={-1} className="text-sm font-semibold text-error" id="learning-error" role="alert">{error}</p>}
      {editing ? <div className="flex flex-wrap gap-2">
        <Button type="submit" isLoading={pending} loadingText={loadingText}>Save changes</Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={onCancel}>Cancel</Button>
      </div> : <TaskActions disabled={pending} back={step > 1 ? () => {
        if (subjectIndex >= 0) move(subjectIndex ? `subject:${subjectIndex - 1}` : 2, true);
        else if (step === 3 && input.subjects.length) move(`subject:${input.subjects.length - 1}`, true);
        else move((step - 1) as Step, true);
      } : undefined}>
        <Action type="submit" icon="arrow" isLoading={pending} loadingText={loadingText}>{step === 3 ? booking ? "Continue to booking" : "Go to Home" : "Continue"}</Action>
      </TaskActions>}
      <p className="sr-only" role="status">{pending ? loadingText : step > 1 && !dirty ? "Progress saved" : ""}</p>
    </form>
  );
  if (editing) return <Card className="parent-entry--worksheet w-full max-w-2xl">{form}</Card>;
  return <Task stage={step - 1} stages={stages} title={subject ? `What feels right for ${subject}?` : questions[step - 1]}
    exit={publicRoutes.home} dirty={dirty} pending={pending} canUnload={() => completed.current}
    description={subject ? "Choose the student’s current confidence and the challenge they would like." : undefined}>
    <LearningView event="onboarding_viewed" />
    <LearningView event="onboarding_step_viewed" value={step} />
    {resumed && <LearningView event="onboarding_resumed" value={resumeStep} />}
    {correction && <p role="status" className="text-sm">Update the student’s school board and class to choose curriculum topics. Your saved learning history is kept.</p>}
    {form}
  </Task>;
}
