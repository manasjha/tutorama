"use client";

import { useId, type ReactNode } from "react";
import { Icon } from "@/components/design-v2/primitives";
import { SubjectIllustration } from "@/components/ui/Illustrations";

import {
  boards, challenge, debate, expertise, goals, grades,
  type LearningInput, type Step,
} from "./options";

import { fieldClass } from "./styles";
const choiceClass = "parent-choice flex min-h-11 items-center gap-3 rounded-xl border border-border-soft px-3 py-2 text-sm has-[:checked]:border-trust-blue has-[:checked]:bg-trust-blue/5";
const legendClass = "mb-2 font-heading text-base font-semibold";
export const stepTitles = ["About the student", "Subjects and current confidence", "What should Tutorama help with?"];

function SelectField({ label, value, options, change, invalid }: {
  label: string; value: string; options: Record<string, string>; change: (value: string) => void; invalid?: boolean;
}) {
  const id = useId();
  return (
    <div className="grid gap-1.5 text-sm font-semibold">
      <label htmlFor={id}>{label}</label>
      <select id={id} aria-invalid={invalid || undefined} aria-describedby={invalid ? "learning-error" : undefined} className={fieldClass} value={value} onChange={(event) => change(event.target.value)} required>
        <option value="">Select an option</option>
        {value && !Object.hasOwn(options, value) && <option value={value} disabled>{value} (select a supported option)</option>}
        {Object.entries(options).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </div>
  );
}

function WorksheetChoices({ label, value, values, onChange, invalid }: {
  label: string; value: string; values: readonly string[]; onChange: (value: string) => void; invalid?: boolean;
}) {
  const name = useId();
  return <fieldset className="grid min-w-0 gap-2">
    <legend className="mb-2 text-sm font-semibold">{label}</legend>
    <div className="flex flex-wrap gap-2">
      {values.map((option, index) => <label key={option} className={choiceClass}>
        <input name={name} type="radio" value={option} checked={value === option} required
          aria-invalid={invalid && index === 0 || undefined} aria-describedby={invalid ? "learning-error" : undefined}
          onChange={() => onChange(option)} />
        {label === "Class" ? `Class ${option}` : option}
      </label>)}
    </div>
  </fieldset>;
}

export function LearningFields({ step, input, change, subjectSelected, subjects, error, focused }: {
  step: Step; input: LearningInput; change: (value: LearningInput) => void;
  subjects: string[];
  error?: string;
  focused?: { subject?: string };
  subjectSelected?: (subject: string) => void;
}) {
  function errorFor(match: boolean) {
    return match && error ? { "aria-invalid": true as const, "aria-describedby": "learning-error" } : {};
  }
  if (step === 1) {
    return (
      <div className="grid gap-4">
        <label className="grid gap-1.5 text-sm font-semibold">
          Student name
          <input className={fieldClass} value={input.student_name} required autoComplete="off" {...errorFor(!!error?.includes("student name"))}
            onChange={(event) => change({ ...input, student_name: event.target.value })} />
        </label>
        <WorksheetChoices label="Class" invalid={error?.includes("student’s class")} value={input.grade} values={grades}
          onChange={(grade) => change({ ...input, grade })} />
        <WorksheetChoices label="School board" invalid={error?.includes("school board")} value={input.board} values={boards}
          onChange={(board) => change({ ...input, board })} />
      </div>
    );
  }
  if (step === 2) {
    return (
      <fieldset className="grid gap-3">
        <legend className={focused ? "sr-only" : legendClass}>{focused?.subject ? "Learning preferences" : "Preferred subjects"}</legend>
        {(focused?.subject ? [focused.subject] : [...subjects, debate]).map((subject, index) => {
          const selected = input.subjects.find((item) => item.subject === subject);
          return (
            <div className="min-w-0" key={subject}>
              {!focused?.subject && <label className={choiceClass}>
                <input type="checkbox" className="size-4 shrink-0 accent-trust-blue" checked={!!selected} {...errorFor(!input.subjects.length && index === 0)}
                  onChange={(event) => {
                    if (event.target.checked) {
                      change({ ...input, subjects: [...input.subjects, { subject, current_expertise: "", desired_challenge: "" }] });
                      subjectSelected?.(subject);
                    } else {
                      change({ ...input, subjects: input.subjects.filter((item) => item.subject !== subject) });
                    }
                  }} />
                <SubjectIllustration subject={subject} compact />
                <span>{subject}{subject === debate && <span className="block text-xs text-text-muted">Classes coming soon</span>}</span>
              </label>}
              {selected && (!focused || focused.subject) && (
                <fieldset className={focused ? "grid gap-4" : "mt-2 grid gap-3 rounded-xl border border-border-soft p-3 sm:grid-cols-2"}>
                  <legend className="sr-only">{subject} learning preferences</legend>
                  <SelectField label="Current confidence" invalid={!!error && !Object.hasOwn(expertise, selected.current_expertise)} value={selected.current_expertise} options={expertise}
                    change={(value) => change({ ...input, subjects: input.subjects.map((item) =>
                      item.subject === subject ? { ...item, current_expertise: value } : item) })} />
                  <SelectField label="Desired challenge" invalid={!!error && !Object.hasOwn(challenge, selected.desired_challenge)} value={selected.desired_challenge} options={challenge}
                    change={(value) => change({ ...input, subjects: input.subjects.map((item) =>
                      item.subject === subject ? { ...item, desired_challenge: value } : item) })} />
                </fieldset>
              )}
            </div>
          );
        })}
      </fieldset>
    );
  }
  return (
    <div className="grid gap-4">
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className={legendClass}>Learning goals</legend>
        {goals.map((goal, index) => (
          <label className={choiceClass} key={goal}>
            <input type="checkbox" className="size-4 shrink-0 accent-trust-blue" checked={input.learning_goals.includes(goal)} {...errorFor(index === 0 && !input.learning_goals.length)}
              onChange={(event) => change({ ...input, learning_goals: event.target.checked
                ? [...input.learning_goals, goal] : input.learning_goals.filter((item) => item !== goal) })} />
            <Icon name="target" />{goal}
          </label>
        ))}
      </fieldset>
      <details open={!focused || !!input.learning_context || !!error?.includes("1,000") || undefined} className="parent-details">
      <summary>Additional context (optional)</summary>
      <label className="grid gap-1.5 text-sm font-semibold">
        Anything else you would like us to understand? (optional)
        <textarea className={fieldClass} rows={3} aria-describedby={error?.includes("1,000") ? "context-hint learning-error" : "context-hint"} aria-invalid={error?.includes("1,000") || undefined} value={input.learning_context}
          onChange={(event) => change({ ...input, learning_context: event.target.value })} />
      </label>
      <p id="context-hint" className="text-sm text-text-muted">Up to 1,000 characters. Please leave out sensitive personal, medical or contact information.</p>
      </details>
    </div>
  );
}

export function LearningSummary({ input, heading }: { input: LearningInput; heading?: ReactNode }) {
  return (
    <section className="grid min-w-0 gap-3 [overflow-wrap:anywhere] rounded-xl border border-border-soft bg-background p-4 text-sm">
      {heading}
      <p><strong>{input.student_name}</strong><br />Class {input.grade} · {input.board}</p>
      <ul className="grid gap-2">
        {input.subjects.map((item) => (
          <li key={item.subject}>
            <strong>{item.subject}</strong>
            <p>{expertise[item.current_expertise as keyof typeof expertise]} · {challenge[item.desired_challenge as keyof typeof challenge]}</p>
          </li>
        ))}
      </ul>
      {input.learning_goals.length > 0 && <p><strong>Learning goals</strong><br />{input.learning_goals.join(" · ")}</p>}
      {input.learning_context && <p className="whitespace-pre-wrap"><strong>Additional context</strong><br />{input.learning_context}</p>}
    </section>
  );
}
