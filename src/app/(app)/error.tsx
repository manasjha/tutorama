"use client";

import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";

export default function LearningError() {
  return (
    <div className="grid gap-4">
      <ErrorState title="We could not load this page" message="Please retry." />
      <Button className="justify-self-start" onClick={() => window.location.reload()}>Retry</Button>
    </div>
  );
}
