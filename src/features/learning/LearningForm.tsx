"use client";

import { useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { appRoutes } from "@/lib/constants/routes";
import { adaptPreferences, curriculumSubjects, type SubjectCatalogue } from "./catalogue";
import { saveLearningInput } from "./actions";
import { recordLearningEvent } from "./record-event";
import { LearningFields, LearningSummary, stepTitles } from "./LearningFields";
import type { LearningInput, Step } from "./options";
import { LearningView } from "./Tracking";

export function LearningForm({ initial, resumeStep, resumed, catalogue, correction, editing = false, onCancel, onSaved }: {
  initial: LearningInput; resumeStep: Step; resumed?: boolean; editing?: boolean;
  catalogue: SubjectCatalogue; correction?: boolean;
  onCancel?: () => void; onSaved?: () => void;
}) {
  const [input, setInput] = useState(initial);
  const [step, setStep] = useState(resumeStep);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  function move(next: Step) {
    setStep(next);
    setError("");
    requestAnimationFrame(() => heading.current?.focus());
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving.current) return;
    saving.current = true;
    setPending(true);
    setError("");
    let navigating = false;
    try {
      const result = await saveLearningInput(editing ? "edit" : step, input);
      if (result.status === "error") {
        setError(result.message);
      } else if (result.status === "completed") {
        // A fresh request reads the committed profile and rebuilds the authenticated shell.
        window.location.replace(`${appRoutes.dashboard}#first-class-offer`);
        navigating = true;
      } else if (editing) {
        onSaved?.();
      } else if (step < 3) {
        move((step + 1) as Step);
      }
    } catch {
      setError(!editing && step === 3
        ? "We couldn’t confirm your setup. Your answers are still here. Select Continue to try again."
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
    const hasChangedCurriculum = next.board !== input.board || next.grade !== input.grade;
    setInput(hasChangedCurriculum ? {
      ...next,
      subjects: adaptPreferences(
        [...next.subjects, ...initial.subjects.filter((item) => !next.subjects.some((selected) => selected.subject === item.subject))],
        curriculumSubjects(catalogue, next.board, next.grade),
      ),
    } : next);
  }
  const fields = editing ? [1, 2, 3] as const : [step];
  return (
    <Card className="w-full max-w-2xl">
      {!editing && (
        <>
          <LearningView event="onboarding_viewed" />
          <LearningView event="onboarding_step_viewed" value={step} />
          {resumed && <LearningView event="onboarding_resumed" value={resumeStep} />}
          {correction && <p role="status" className="mb-3 text-sm">To choose curriculum topics, update the student’s school board and class. Your saved learning history is kept.</p>}
          <p className="text-sm font-semibold text-trust-blue">Step {step} of 3</p>
          <progress className="mt-2 h-2 w-full accent-trust-blue" aria-label="Onboarding progress" value={step} max={3} />
        </>
      )}
      <form className="mt-4 grid gap-4" onSubmit={submit} noValidate aria-busy={pending} aria-describedby={error ? "learning-error" : undefined}>
        <fieldset disabled={pending} className="grid min-w-0 gap-6">
          {fields.map((field) => (
            <section className="grid min-w-0 gap-3" key={field}>
              <h2 className="font-heading text-xl font-semibold" tabIndex={-1} ref={!editing ? heading : undefined}>{stepTitles[field - 1]}</h2>
              {field === 2 && !editing && <p className="text-sm text-text-muted">Confidence can vary by subject. Choose what feels closest today.</p>}
              <LearningFields step={field} input={input} change={changeInput} subjects={available}
                subjectSelected={editing ? undefined : (subject) => { void recordLearningEvent("onboarding_subject_selected", appRoutes.onboarding, subject); }} />
            </section>
          ))}
          {!editing && step === 3 && <LearningSummary input={input} heading={<h3 className="font-heading font-semibold">Review the learning profile</h3>} />}
        </fieldset>
        {error && <p className="text-sm font-semibold text-error" id="learning-error" role="alert">{error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {(editing || step > 1) && <Button className="order-2" disabled={pending} variant="ghost" type="button"
            onClick={editing ? onCancel : () => move((step - 1) as Step)}>{editing ? "Cancel" : "Back"}</Button>}
          <Button type="submit" isLoading={pending} loadingText={loadingText}>
            {editing ? "Save changes" : step === 3 ? "Continue to Book the First Class" : "Continue"}
          </Button>
        </div>
      </form>
      <p className="sr-only" role="status">{pending ? loadingText : ""}</p>
    </Card>
  );
}
