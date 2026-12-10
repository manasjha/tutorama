"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { appRoutes } from "@/lib/constants/routes";
import { recordLearningEvent } from "./record-event";
import { LearningForm } from "./LearningForm";
import { LearningSummary } from "./LearningFields";
import type { SubjectCatalogue } from "./catalogue";
import type { LearningInput } from "./options";

export function ProfileEditor({ input, catalogue }: { input: LearningInput; catalogue: SubjectCatalogue }) {
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  if (editing) {
    return <LearningForm initial={input} catalogue={catalogue} editing resumeStep={1} onCancel={() => setEditing(false)}
      onSaved={() => { setEditing(false); setSaved(true); }} />;
  }

  return (
    <section className="grid gap-3">
      <h2 className="font-heading text-xl font-semibold">Student learning profile</h2>
      <LearningSummary input={input} />
      {saved && <p role="status" className="text-sm">Learning profile saved.</p>}
      <Button className="justify-self-start" onClick={() => {
        setSaved(false);
        setEditing(true);
        void recordLearningEvent("student_profile_edit_started", appRoutes.profile);
      }}>Edit student learning profile</Button>
    </section>
  );
}
