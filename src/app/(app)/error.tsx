"use client";

import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";

export default function LearningError() {
  const [pending, setPending] = useState(false);
  return (
    <div className="grid gap-4">
      <ErrorState title="We could not load this page" message="Please retry." />
      <Button className="justify-self-start" isLoading={pending} loadingText="Reloading…" onClick={() => {
        setPending(true);
        window.location.reload();
      }}>Retry</Button>
      <span className="sr-only" role="status">{pending ? "Reloading page…" : ""}</span>
    </div>
  );
}
