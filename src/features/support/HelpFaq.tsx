"use client";

import { recordLearningEvent } from "@/features/learning/record-event";
import { appRoutes } from "@/lib/constants/routes";

export function HelpFaq({ question, answer, index }: { question: string; answer: string; index: number }) {
  return (
    <details className="rounded-xl border border-border-soft bg-card px-4"
      onToggle={(event) => {
        if (event.currentTarget.open) void recordLearningEvent("help_faq_expanded", appRoutes.help, index + 1);
      }}>
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-trust-blue">{question}</summary>
      <p className="pb-4 text-sm leading-6 text-text-muted">{answer}</p>
    </details>
  );
}
