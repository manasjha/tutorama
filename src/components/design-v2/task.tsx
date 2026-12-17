"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Action, ActionBar, StepHeader } from "./primitives";
import { LandingWordmark } from "@/components/landing/LandingWordmark";
import { NavigationLink, useTaskNavigation } from "@/components/layout/NavigationProgress";

export const bookingStages = ["Learning", "Location", "Time", "Tutor", "Review"] as const;

export function Task({ stage, stages, title, description, exit, dirty = false, pending = false, loading = false, canUnload, onExit, children }: {
  stage: number; stages: readonly string[]; title: string; description?: string;
  exit: string; dirty?: boolean; pending?: boolean; loading?: boolean;
  canUnload?: () => boolean; onExit?: () => void; children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const router = useRouter();
  const navigate = useTaskNavigation();
  const exiting = useRef(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!loading) heading.current?.focus({ preventScroll: false });
  }, [title, loading]);

  useEffect(() => {
    if (!dirty && !pending) return;
    function warn(event: BeforeUnloadEvent) {
      if (canUnload?.()) return;
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [canUnload, dirty, pending]);

  function leave() {
    if (pending || exiting.current) return;
    if (dirty && !window.confirm("Leave and discard changes that have not been saved? Choose Cancel to keep working.")) return;
    onExit?.();
    exiting.current = true;
    setLeaving(true);
    if (navigate) navigate(exit);
    else router.push(exit);
  }

  return <section className="v2-task" aria-labelledby="task-question">
    <header className="v2-task-header">
      <LandingWordmark staticMark />
      <Action look="text" icon="close" disabled={pending || leaving} onClick={leave}>{leaving ? "Leaving…" : "Exit"}</Action>
    </header>
    <StepHeader current={stage} steps={stages} />
    <div className="v2-task-question">
      <h1 id="task-question" ref={heading} tabIndex={-1}>{title}</h1>
      {description && <p>{description}</p>}
    </div>
    {children}
  </section>;
}

export function TaskActions({ back, backHref, disabled, children }: {
  back?: () => void; backHref?: string; disabled?: boolean; children: ReactNode;
}) {
  return <ActionBar sticky>
    {backHref && <NavigationLink className="parent-link" href={backHref}>Back</NavigationLink>}
    {back && <Action className="v2-task-back" look="text" icon="back" onClick={back} disabled={disabled}>Back</Action>}
    {children}
  </ActionBar>;
}

export function useTaskStep<T extends string | number>(initial: T, steps: readonly T[], canRestore?: (step: T) => boolean) {
  const [step, setStep] = useState(initial);
  const path = usePathname();
  const restore = useRef(canRestore);

  useEffect(() => { restore.current = canRestore; }, [canRestore]);
  useEffect(() => {
    function pop(event: PopStateEvent) {
      if (location.pathname !== path) return;
      const next = event.state?.tutoramaTaskStep as T | undefined;
      const allowed = (candidate: T) => restore.current?.(candidate) ?? true;
      const fallback = allowed(initial) ? initial : steps.find(allowed) ?? initial;
      setStep(next !== undefined && steps.includes(next) && allowed(next) ? next : fallback);
    }
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, [initial, path, steps]);

  function move(next: T, replace = false) {
    const previous = window.history.state;
    if (replace && previous?.tutoramaTaskPrevious === next) {
      window.history.back();
      return;
    }
    const state = {
      ...previous,
      tutoramaTaskStep: next,
      tutoramaTaskPrevious: replace ? previous?.tutoramaTaskPrevious : step,
    };
    if (replace) window.history.replaceState(state, "", location.href);
    else {
      // Stamp the entry we came from so browser Back can restore this step.
      window.history.replaceState({ ...previous, tutoramaTaskStep: step }, "", location.href);
      window.history.pushState(state, "", location.href);
    }
    setStep(next);
  }

  return [step, move] as const;
}
