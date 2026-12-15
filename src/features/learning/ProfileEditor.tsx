"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { appRoutes } from "@/lib/constants/routes";
import { recordLearningEvent } from "./record-event";
import { LearningForm } from "./LearningForm";
import { LearningSummary } from "./LearningFields";
import type { SubjectCatalogue } from "./catalogue";
import type { LearningInput } from "./options";

export function ProfileEditor({ input, catalogue }: { input: LearningInput; catalogue: SubjectCatalogue }) {
  const [current, setCurrent] = useState(input);
  const [editing, setEditing] = useState<"basics" | "preferences" | null>(null);
  const [saved, setSaved] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  function edit(section: "basics" | "preferences") {
    setSaved(false);
    setEditing(section);
    requestAnimationFrame(() => heading.current?.focus());
    void recordLearningEvent("student_profile_edit_started", appRoutes.profile);
  }

  function close() {
    setEditing(null);
    requestAnimationFrame(() => heading.current?.focus());
  }

  return <section className="grid gap-3">
    <h2 ref={heading} tabIndex={-1} className="font-heading text-xl font-semibold">
      {editing === "basics" ? "Edit student basics" : editing ? "Edit learning preferences" : "Student learning profile"}
    </h2>
    {editing ?
      <LearningForm initial={current} catalogue={catalogue} editing editSection={editing} resumeStep={1} onCancel={close}
        onSaved={(next) => { setCurrent(next); setSaved(true); close(); }} />
      : <>
        {saved && <p role="status" className="text-sm text-success">Learning profile saved.</p>}
        <dl className="parent-ruled">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-soft py-2">
            <div><dt className="parent-meta">Student basics</dt><dd>{current.student_name} · Class {current.grade} · {current.board}</dd></div>
            <Button variant="secondary" onClick={() => edit("basics")}>Edit basics</Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-soft py-2">
            <div><dt className="parent-meta">Learning preferences</dt><dd>{current.subjects.map(({ subject }) => subject).join(" · ")}</dd></div>
            <Button variant="secondary" onClick={() => edit("preferences")}>Edit learning preferences</Button>
          </div>
        </dl>
        <details className="parent-details"><summary>View the full learning profile</summary><LearningSummary input={current} /></details>
      </>}
  </section>;
}
