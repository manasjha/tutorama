"use client";

import { SubjectIllustration } from "@/components/ui/Illustrations";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { NavigationLink, useTaskNavigation } from "@/components/layout/NavigationProgress";
import { Action, Choice, Icon } from "@/components/design-v2/primitives";
import { bookingStages, Task, TaskActions, useTaskStep } from "@/components/design-v2/task";
import type { LearningEvent } from "@/features/learning/analytics";
import { challenge, debate, expertise, type Preference } from "@/features/learning/options";
import { recordLearningEvent } from "@/features/learning/record-event";
import { fieldClass } from "@/features/learning/styles";
import { LearningView } from "@/features/learning/Tracking";
import { appRoutes } from "@/lib/constants/routes";
import { saveBooking } from "./actions";
import { bookingSubject, readIntent, finishIntent } from "./landing-intent";
import { Materials } from "./Materials";
import {
  estimateTopic, objectives, timeLimitMessage, topicCountMessage, type AttachmentSummary,
  type BookingDraft, type BookingInput, type CurriculumTopic, type EstimateConfig, type TopicSnapshot,
} from "./model";

const stages = ["subject", "topics", "goal", "estimate"] as const;
type LearningStage = typeof stages[number];

const questions: Record<LearningStage, string> = {
  subject: "What would you like help with?",
  topics: "Which topics should we focus on?",
  goal: "What is the goal for this class?",
  estimate: "Here’s the learning plan.",
};

type Saved = { draft: BookingDraft; snapshots: TopicSnapshot[] };
type Job = { input: BookingInput; complete: boolean; requestId: string };

function track(event: LearningEvent, value?: string) {
  void recordLearningEvent(event, appRoutes.scheduleClass, value);
}

const objectiveIcons = {
  learn_from_scratch: "book",
  concept_clarity: "search",
  problem_solving: "target",
  exam_preparation: "clipboard",
  clear_doubts: "message",
  revision: "retry",
} as const;

export function BookingForm({ topics, saved, config, catalogueChanged, estimateChanged, preferences, attachments, repeatSubject, editStage, checkoutAvailable }: {
  topics: CurriculumTopic[]; saved: Saved | null; config: EstimateConfig;
  catalogueChanged: boolean; estimateChanged: boolean;
  preferences: Preference[]; attachments: AttachmentSummary[]; repeatSubject?: string;
  editStage?: string; checkoutAvailable: boolean;
}) {
  const router = useRouter();
  const navigate = useTaskNavigation();
  const [topicLimit, setTopicLimit] = useState(6);
  const [estimate, setEstimate] = useState(config);
  const [reviewEstimate, setReviewEstimate] = useState(estimateChanged);
  const subjects = [...new Set(topics.map((topic) => topic.subject))].sort();
  const preferred = preferences.map(({ subject }) => subject).filter((subject) => subjects.includes(subject));
  const otherSubjects = subjects.filter((subject) => !preferred.includes(subject));
  const draft = saved?.draft;
  const suggested = !draft && repeatSubject && subjects.includes(repeatSubject) ? repeatSubject : "";
  const suggestedPreference = preferences.find(item => item.subject === suggested);
  const [all, setAll] = useState(preferred.length === 0 || !!(draft?.subject || suggested) && !preferred.includes(draft?.subject ?? suggested));
  const [conflict, setConflict] = useState("");
  const [subjectHint, setSubjectHint] = useState("");
  const [search, setSearch] = useState("");
  const searched = useRef(false);
  const [input, setInput] = useState<BookingInput>({
    subject: draft && subjects.includes(draft.subject) ? draft.subject : suggested,
    topicIds: catalogueChanged ? [] : saved?.snapshots.map((topic) => topic.topic_id) ?? [],
    objective: draft?.learning_objective ?? "",
    expertise: draft?.current_expertise_snapshot ?? suggestedPreference?.current_expertise ?? "grade_level",
    challenge: draft?.challenge_level_snapshot ?? suggestedPreference?.desired_challenge ?? "balanced",
    context: draft?.learning_requirement ?? "",
  });
  useEffect(() => {
    const intent = readIntent();
    if (!intent) return;

    const subject = bookingSubject(intent.subject, topics.map(topic => topic.subject));
    const preference = preferences.find(item => item.subject === subject);
    const timer = setTimeout(() => {
      const profile = topics[0];
      const mismatch = (intent.grade && intent.grade !== profile.grade) || (intent.board && intent.board !== profile.board);
      if (draft || repeatSubject || mismatch) {
        setConflict(`Your ${draft ? "saved draft" : "profile"} uses Class ${profile.grade}, ${profile.board}${draft ? ", " + draft.subject : ""}. You requested ${[intent.subject, intent.grade && "Class " + intent.grade, intent.board].filter(Boolean).join(", ")}.`);
      }
      if (draft || repeatSubject) return finishIntent(intent, "existing_draft");
      if (intent.subject && !preference) setAll(true);
      if (intent.subject && !subject) {
        setSubjectHint(`Choose the specific subject for ${intent.subject} in your child’s curriculum.`);
      }
      setInput(current => current.subject || current.objective ? current : {
        ...current, subject, objective: intent.goal,
        expertise: preference?.current_expertise ?? current.expertise,
        challenge: preference?.desired_challenge ?? current.challenge,
      });
      finishIntent(intent, intent.subject && !subject ? "unavailable_subject" : "");
    }, 0);
    return () => clearTimeout(timer);
  }, [draft, repeatSubject, topics, preferences]);
  const [id, setId] = useState(draft?.id ?? null);
  const revision = useRef({ id: draft?.id ?? null, revision: draft?.revision ?? null });
  const resume: LearningStage = !draft || !input.subject ? "subject" : !input.topicIds.length ? "topics"
    : !input.objective ? "goal" : "estimate";
  const [initialStage] = useState<LearningStage>(() => editStage === "subject" || editStage === "1" ? "subject"
    : editStage === "topics" && input.subject ? "topics" : editStage === "goal" && input.topicIds.length ? "goal" : resume);
  const [stage, move] = useTaskStep(initialStage, stages, next => next === "subject" || !!input.subject &&
    (next === "topics" || !!input.topicIds.length && (next === "goal" || !!input.objective)));
  const topicScroll = useRef(0);
  const [pending, setPending] = useState<"save" | "continue" | null>(null);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const [rule, setRule] = useState("");
  const [materialBusy, setMaterialBusy] = useState(false);
  const busy = useRef(false);
  const queued = useRef<Job | null>(null);
  const retry = useRef<Job | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [moving, setMoving] = useState(false);
  const invalidated = useRef(catalogueChanged);
  const total = topics.reduce((sum, topic) => input.topicIds.includes(topic.id)
    ? sum + (estimateTopic(estimate, topic, input.expertise, input.challenge) ?? 0) : sum, 0);
  const overTime = input.topicIds.length === 2 && total > 70;
  const visible = topics.filter((topic) => topic.subject === input.subject &&
    topic.topic_name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));

  useEffect(() => () => clearTimeout(debounce.current), []);
  function changeStage(next: LearningStage) {
    if (stage === "topics") topicScroll.current = window.scrollY;
    setRule("");
    move(next, stages.indexOf(next) < stages.indexOf(stage));
  }

  useEffect(() => {
    if (stage !== "topics" || !topicScroll.current) return;
    const id = requestAnimationFrame(() => window.scrollTo(0, topicScroll.current));
    return () => cancelAnimationFrame(id);
  }, [stage]);

  async function drain() {
    if (busy.current) return;
    busy.current = true;
    try {
      while (retry.current || queued.current) {
        const job = retry.current ?? queued.current;
        if (!job) break;
        if (!retry.current) queued.current = null;
        setPending(job.complete ? "continue" : "save");
        setError("");
        let result;
        try {
          result = await saveBooking(job.input, revision.current.id, revision.current.revision, job.requestId, job.complete, estimate.version);
        } catch {
          retry.current = job;
          setError("We couldn’t confirm the save. Your changes are still here. Try again.");
          return;
        }
        if (result.config) {
          // Keep local inputs visible and require another explicit Continue with the new estimate.
          retry.current = null;
          queued.current = null;
          setEstimate(result.config);
          setReviewEstimate(true);
          return;
        }
        if (!result.data) {
          retry.current = result.retrySameRequest ? job : null;
          if (!queued.current && !result.retrySameRequest) queued.current = job;
          setError(result.error ?? "We couldn’t save your changes. Try again.");
          return;
        }
        retry.current = null;
        const { id: savedId, revision: savedRevision, step } = result.data;
        revision.current = { id: savedId, revision: savedRevision };
        setId(savedId);
        if (job.complete && step === "address_timing") {
          setReviewEstimate(false);
          if (!queued.current) {
            setDirty(false);
            setMoving(true);
            if (navigate) navigate(appRoutes.bookingAddress);
            else router.push(appRoutes.bookingAddress);
          }
        }
      }
      if (!debounce.current) setDirty(false);
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  function queue(next: BookingInput, done = false) {
    if (!next.subject) return;
    queued.current = { input: next, complete: done, requestId: crypto.randomUUID() };
    setDirty(true);
    void drain();
  }

  function update(next: BookingInput, delay = false) {
    setError("");
    setInput(next);
    setRule("");
    clearTimeout(debounce.current);
    debounce.current = undefined;
    if (delay) {
      if (!next.subject) return;
      setDirty(true);
      debounce.current = setTimeout(() => {
        debounce.current = undefined;
        queue(next);
      }, 450);
    } else {
      queue(next);
    }
  }

  function selectSubject(subject: string) {
    if (subject === input.subject && !invalidated.current) return;
    const pref = preferences.find((item) => item.subject === subject);
    invalidated.current = false;
    setSearch("");
    setTopicLimit(6);
    topicScroll.current = 0;
    track("booking_subject_selected", subject);
    update({ ...input, subject, topicIds: [], expertise: pref?.current_expertise ?? "grade_level",
      challenge: pref?.desired_challenge ?? "balanced" });
  }

  function selectTopic(topic: CurriculumTopic) {
    const topicIds = input.topicIds;
    if (topicIds.includes(topic.id)) {
      track("booking_topic_removed", topic.id);
      update({ ...input, topicIds: topicIds.filter((id) => id !== topic.id) });
      return;
    }
    if (topicIds.length === 2) {
      track("booking_topic_limit_blocked");
      setRule("You can choose a maximum of two topics.");
      return;
    }
    const minutes = estimateTopic(estimate, topic, input.expertise, input.challenge);
    if (minutes === null) {
      setRule("The estimate is unavailable for this topic. Try another topic or contact Tutorama.");
      return;
    }
    if (topicIds.length && total + minutes > 70) {
      track("booking_topic_time_limit_blocked");
      setRule(timeLimitMessage);
      return;
    }
    invalidated.current = false;
    track("booking_topic_selected", topic.id);
    update({ ...input, topicIds: [...topicIds, topic.id] });
  }

  function continueBooking() {
    if (conflict || moving || materialBusy || pending === "continue") return;
    if (!input.subject) return setRule("Choose a subject to continue.");
    if (stage === "subject") return changeStage("topics");
    if (!input.topicIds.length) return setRule(topicCountMessage);
    if (overTime) return setRule(timeLimitMessage);
    if (stage === "topics") return changeStage("goal");
    if (!input.objective) return setRule("Choose a learning objective to continue.");
    if (stage === "goal") return changeStage("estimate");
    if (draft?.current_step === "address_timing" && !catalogueChanged && !reviewEstimate && !dirty
      && revision.current.revision === draft.revision) {
      setMoving(true);
      if (navigate) navigate(appRoutes.bookingAddress);
      else router.push(appRoutes.bookingAddress);
      return;
    }
    clearTimeout(debounce.current);
    debounce.current = undefined;
    queue(input, true);
  }

  return (
    <Task stage={0} stages={bookingStages} title={questions[stage]}
      description={stage === "topics" ? "Choose one or two topics for this class." : undefined}
      exit={appRoutes.dashboard} dirty={dirty} pending={pending !== null || moving || materialBusy} onExit={() => clearTimeout(debounce.current)}>
      {conflict && <Card className="grid gap-2">
        <p>{conflict}</p>
        <Action onClick={() => setConflict("")}>Keep saved {draft ? "draft" : "profile"}</Action>
        {draft && <Action look="text" onClick={() => { setConflict(""); changeStage("subject"); }}>Review draft subjects</Action>}
        <NavigationLink className="parent-link" href={appRoutes.profile + "?from=booking"}>Edit student profile</NavigationLink>
      </Card>}
      {saved && <LearningView event="booking_draft_resumed" value={saved.draft.id} />}
      {catalogueChanged && <ErrorState title="Review your topics" message="The curriculum has changed since this booking was saved. Choose current topics to continue." />}
      {draft?.current_step === "address_timing" && stage !== "estimate" && <p className="text-sm text-text-muted">
        Changing learning requirements can release your reserved time and tutor. You’ll review the current quote again before checkout.
      </p>}
      {reviewEstimate && <Card className="bg-trust-blue/5 text-sm">
        <p role="status">The estimate has been updated. Review the recommended classes before continuing.</p>
      </Card>}
      {!checkoutAvailable && stage === "subject" && <p className="border-l-2 border-warning pl-3 text-sm">
        Online checkout is currently unavailable. <NavigationLink className="parent-link" href={`${appRoutes.help}#contact`}>Get booking help</NavigationLink>
      </p>}
      <div className="v2-task-action-content grid content-start gap-5">
        <fieldset disabled={!!conflict || pending === "continue" || moving || materialBusy} className="grid min-w-0 gap-5">
          {stage === "subject" && <fieldset className="v2-card-choices grid gap-2">
            <legend className="sr-only">Subject</legend>
            {subjectHint && !input.subject && <p role="status">{subjectHint}</p>}
            {[...preferred, ...(all ? otherSubjects : [])].map((subject) => (
              <Choice key={subject} label={subject} appearance="row" mode="radio" name="booking-subject"
                leading={<SubjectIllustration subject={subject} compact />}
                checked={input.subject === subject} onChange={() => selectSubject(subject)} />
            ))}
            {!all && otherSubjects.length > 0 && <Button className="justify-self-start" variant="ghost" onClick={() => {
              setAll(true);
              track("booking_all_subjects_expanded");
            }}>See all subjects</Button>}
            <p className="text-sm text-text-muted">{debate} · Coming soon</p>
            <NavigationLink className="parent-link w-fit" href={`${appRoutes.profile}?from=booking`} onClick={event => { if (dirty || pending) event.preventDefault(); }}>Edit student profile</NavigationLink>
          </fieldset>}
          {stage === "topics" && (
              <fieldset className="grid gap-2">
                <legend className="sr-only">Choose one or two topics</legend>
                <label className="grid gap-1 text-sm font-semibold">Search {input.subject} topics
                  <input className={fieldClass} type="search" value={search} onChange={(event) => {
                    const value = event.target.value;
                    setSearch(value);
                    setTopicLimit(6);
                    if (value.trim() && !searched.current) {
                      searched.current = true;
                      track("booking_topic_search_used");
                    }
                  }} />
                </label>
                <div className="grid gap-1 rounded-lg bg-background p-3" aria-live="polite">
                  <p className="parent-meta">{input.topicIds.length} of 2 selected{total > 0 && ` · ${total} min estimated`}</p>
                  {input.topicIds.length > 0 && <ul className="flex flex-wrap gap-1" aria-label="Selected topics">
                    {topics.filter(topic => input.topicIds.includes(topic.id)).map(topic => <li key={topic.id}>
                      <Button variant="ghost" onClick={() => selectTopic(topic)}>Remove {topic.topic_name}</Button>
                    </li>)}
                  </ul>}
                </div>
                {visible.length === 0 && (
                  <div className="grid justify-items-start gap-2 text-sm">
                    <p>No topics match your search.</p>
                    <Button variant="ghost" onClick={() => setSearch("")}>Clear search</Button>
                  </div>
                )}
                <div className="v2-card-choices grid gap-2">
                  {visible.slice(0, topicLimit).map((topic) => {
                    const minutes = estimateTopic(estimate, topic, input.expertise, input.challenge);
                    return <div className="v2-topic-card" key={topic.id}>
                      <Choice label={topic.topic_name} appearance="row" disabled={minutes === null}
                        checked={input.topicIds.includes(topic.id)} onChange={() => selectTopic(topic)}
                        detail={`${minutes === null ? "Estimate unavailable" : `${minutes} min · ${topic.sizing} complexity`}${topic.topic_group ? ` · ${topic.topic_group}` : ""}`} />
                      {(topic.summary || topic.key_concepts?.length || topic.self_practice_minutes !== null) ?
                        <details className="mx-3 border-t border-border-soft px-2 pb-1 text-sm text-text-muted">
                          <summary className="min-h-11 cursor-pointer content-center">About {topic.topic_name}</summary>
                          {topic.summary && <p>{topic.summary}</p>}
                          {!!topic.key_concepts?.length && <p>{topic.key_concepts.join(" · ")}</p>}
                          {topic.self_practice_minutes !== null && <p>Suggested practice: {topic.self_practice_minutes} min</p>}
                        </details> : null}
                    </div>;
                  })}
                </div>
                {visible.length > topicLimit && <Button variant="secondary" className="justify-self-start"
                  onClick={() => setTopicLimit(topicLimit + 6)}>Show more topics</Button>}
              </fieldset>
          )}
          {stage === "goal" && <>
              <fieldset className="v2-card-choices grid gap-2 sm:grid-cols-2">
                <legend className="sr-only">Learning objective (required)</legend>
                {Object.entries(objectives).map(([value, label]) => <Choice key={value} label={label}
                  leading={<Icon name={objectiveIcons[value as keyof typeof objectives]} />} appearance="row" mode="radio" name="booking-objective" checked={input.objective === value} onChange={() => {
                    track("booking_learning_objective_selected", value);
                    update({ ...input, objective: value });
                  }} />)}
              </fieldset>
              <details className="parent-details">
                <summary>Adjust confidence, challenge or add a note</summary>
                <div className="grid gap-3 pb-4 sm:grid-cols-2">
                <label className="grid gap-1 text-sm font-semibold">Current confidence
                  <select className={fieldClass} value={input.expertise} onChange={(event) => {
                    track("booking_expertise_changed", event.target.value);
                    update({ ...input, expertise: event.target.value });
                  }}>
                    {Object.entries(expertise).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-sm font-semibold">Preferred challenge
                  <select className={fieldClass} value={input.challenge} onChange={(event) => {
                    track("booking_challenge_changed", event.target.value);
                    update({ ...input, challenge: event.target.value });
                  }}>
                    {Object.entries(challenge).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                </label>
              </div>
              <label className="grid gap-1 text-sm font-semibold">Help us serve you better (optional)
                <textarea className={fieldClass} rows={3} maxLength={1000} value={input.context}
                  onChange={(event) => update({ ...input, context: event.target.value }, true)} />
              </label>
              </details>
            </>}
        </fieldset>
        {stage === "estimate" && <section className="v2-document grid gap-3 p-5 text-sm" aria-live="polite">
          <dl className="grid gap-3">
            <div><dt className="v2-meta">Subject</dt><dd>{input.subject}</dd></div>
            <div><dt className="v2-meta">Selected topics</dt><dd>
              <ul className="v2-plan-steps mt-2">
                {topics.filter(topic => input.topicIds.includes(topic.id)).map(topic => {
                  const minutes = estimateTopic(estimate, topic, input.expertise, input.challenge);
                  return <li key={topic.id}>{topic.topic_name} · {minutes === null ? "Estimate unavailable" : `${minutes} min estimated`}</li>;
                })}
              </ul>
            </dd></div>
            <div><dt className="v2-meta">Learning goal</dt><dd>{objectives[input.objective as keyof typeof objectives]}</dd></div>
          </dl>
          <div className="flex flex-wrap gap-2 border-b border-border-soft pb-2">
            <Action look="text" onClick={() => changeStage("subject")}>Edit subject</Action>
            <Action look="text" onClick={() => changeStage("topics")}>Edit topics</Action>
            <Action look="text" onClick={() => changeStage("goal")}>Edit goal</Action>
          </div>
          <h2 className="font-heading text-lg font-semibold">Recommended: {Math.ceil(total / 50)} {total <= 50 ? "class" : "classes"} of 50 minutes each.</h2>
          <p>Estimated tutoring time: {total} minutes.</p>
          <p>This is an initial estimate based on the topic, current confidence and preferred challenge. Your tutor may adjust the plan after understanding the student.</p>
          {input.topicIds.length === 1 && total > 50 && <p>This topic may need more than one class. Your first class will begin with the most important concepts and establish the next steps.</p>}
          <p>You are booking one class now. You can book further classes later.</p>
        </section>}
        {(rule || overTime) && <p role="alert" className="text-sm font-semibold text-error">{rule || timeLimitMessage}</p>}
        {id && <details className="parent-details" hidden={stage !== "goal"}>
          <summary>Learning materials (optional)</summary>
          <Materials draftId={id} initial={attachments} busy={materialBusy || pending === "continue" || moving} onBusy={setMaterialBusy} />
        </details>}
        {error && <div role="alert" className="grid justify-items-start gap-2">
          <ErrorState title="Changes need attention" message={error} />
          <Button variant="secondary" isLoading={pending !== null} loadingText="Retrying…" onClick={() => void drain()}>Retry save</Button>
        </div>}
        <p role="status" className="text-sm text-text-muted">{pending ? "Saving booking…" : dirty ? "Unsaved changes" : id ? "Draft saved" : ""}</p>
      </div>
      <TaskActions disabled={!!conflict || pending === "continue" || moving || materialBusy}
        back={stage === "subject" ? undefined : () => changeStage(stages[stages.indexOf(stage) - 1])}>
        <Action icon="arrow" disabled={!!conflict || materialBusy || (stage === "estimate" && (pending === "save" || overTime || !!error))}
          isLoading={pending === "continue" || moving} loadingText={moving ? "Opening location…" : "Saving requirements…"}
          onClick={continueBooking}>{stage === "estimate" ? "Continue to location" : "Continue"}</Action>
      </TaskActions>
    </Task>
  );
}
