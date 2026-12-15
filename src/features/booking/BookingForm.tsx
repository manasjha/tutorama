"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { NavigationLink } from "@/components/layout/NavigationProgress";
import type { LearningEvent } from "@/features/learning/analytics";
import { challenge, debate, expertise, type Preference } from "@/features/learning/options";
import { recordLearningEvent } from "@/features/learning/record-event";
import { fieldClass } from "@/features/learning/styles";
import { LearningView } from "@/features/learning/Tracking";
import { appRoutes } from "@/lib/constants/routes";
import { saveBooking } from "./actions";
import { Materials } from "./Materials";
import {
  estimateTopic, objectives, timeLimitMessage, topicCountMessage, type AttachmentSummary,
  type BookingDraft, type BookingInput, type CurriculumTopic, type EstimateConfig, type TopicSnapshot,
} from "./model";

type Saved = { draft: BookingDraft; snapshots: TopicSnapshot[] };
type Job = { input: BookingInput; complete: boolean; requestId: string };

function track(event: LearningEvent, value?: string) {
  void recordLearningEvent(event, appRoutes.scheduleClass, value);
}

export function BookingForm({ topics, saved, config, catalogueChanged, estimateChanged, preferences, attachments, repeatSubject }: {
  topics: CurriculumTopic[]; saved: Saved | null; config: EstimateConfig;
  catalogueChanged: boolean; estimateChanged: boolean;
  preferences: Preference[]; attachments: AttachmentSummary[]; repeatSubject?: string;
}) {
  const router = useRouter();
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
  const [id, setId] = useState(draft?.id ?? null);
  const revision = useRef({ id: draft?.id ?? null, revision: draft?.revision ?? null });
  const [complete, setComplete] = useState(!catalogueChanged && !estimateChanged && draft?.current_step === "address_timing");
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
  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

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
          setComplete(false);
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
          setComplete(true);
          if (!queued.current) {
            setDirty(false);
            setMoving(true);
            router.push(appRoutes.bookingAddress);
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
    setComplete(false);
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
    if (!input.topicIds.length) return setRule(topicCountMessage);
    if (overTime) return setRule(timeLimitMessage);
    if (!input.objective) return setRule("Choose a learning objective to continue.");
    clearTimeout(debounce.current);
    debounce.current = undefined;
    queue(input, true);
  }

  return (
    <div className="grid max-w-3xl gap-4">
      {saved && <LearningView event="booking_draft_resumed" value={saved.draft.id} />}
      {catalogueChanged && <ErrorState title="Review your topics" message="The curriculum has changed since this booking was saved. Choose current topics to continue." />}
      {reviewEstimate && <Card className="bg-trust-blue/5 text-sm">
        <p role="status">The estimate has been updated. Review the recommended classes before continuing.</p>
      </Card>}
      {complete && !moving ? (
        <Card className="grid gap-3">
          <h2 className="font-heading text-xl font-semibold">Learning requirements saved</h2>
          <div className="flex flex-wrap items-center gap-3">
            <NavigationLink className="min-h-11 content-center font-semibold text-trust-blue underline" href={appRoutes.bookingAddress}>Choose address and time</NavigationLink>
            <NavigationLink className="min-h-11 content-center font-semibold text-trust-blue underline" href={appRoutes.dashboard}>Back to Home</NavigationLink>
            <Button variant="ghost" onClick={() => setComplete(false)}>Review learning requirements</Button>
          </div>
        </Card>
      ) : null}
      <Card className="grid gap-5">
        <fieldset disabled={pending === "continue" || moving || materialBusy} className="grid min-w-0 gap-5">
          <fieldset className="grid gap-2">
            <legend className="mb-2 font-heading text-lg font-semibold">Subject</legend>
            {[...preferred, ...(all ? otherSubjects : [])].map((subject) => (
              <label key={subject} className="parent-choice flex min-h-11 items-center gap-3 border px-3 text-sm">
                <input type="radio" name="booking-subject" checked={input.subject === subject} onChange={() => selectSubject(subject)} />
                {subject}
              </label>
            ))}
            {!all && otherSubjects.length > 0 && <Button className="justify-self-start" variant="ghost" onClick={() => {
              setAll(true);
              track("booking_all_subjects_expanded");
            }}>See all subjects</Button>}
            <p className="text-sm text-text-muted">{debate} · Coming Soon</p>
          </fieldset>
          {input.subject && (
            <>
              <fieldset className="grid gap-2">
                <legend className="mb-2 font-heading text-lg font-semibold">Choose one or two topics</legend>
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
                <div className="grid gap-1 border-b border-border-soft pb-2" aria-live="polite">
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
                <div className="grid divide-y divide-border-soft border-y border-border-soft">
                  {visible.slice(0, topicLimit).map((topic) => {
                    const minutes = estimateTopic(estimate, topic, input.expertise, input.challenge);
                    return <div key={topic.id}>
                      <label className="parent-choice flex min-h-12 items-start gap-3 px-3 py-2 text-sm">
                        <input className="mt-1.5 shrink-0" type="checkbox" disabled={minutes === null}
                          checked={input.topicIds.includes(topic.id)} onChange={() => selectTopic(topic)} />
                        <span><strong>{topic.topic_name}</strong><br />
                          <span className="text-text-muted">{minutes === null ? "Estimate unavailable" : `${minutes} min · ${topic.sizing} complexity`}
                            {topic.topic_group ? ` · ${topic.topic_group}` : ""}</span>
                        </span>
                      </label>
                      {(topic.summary || topic.key_concepts?.length || topic.self_practice_minutes !== null) ?
                        <details className="px-7 pb-1 text-sm text-text-muted">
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
              <label className="grid gap-1 text-sm font-semibold">Learning objective (required)
                <select className={fieldClass} value={input.objective} onChange={(event) => {
                  track("booking_learning_objective_selected", event.target.value);
                  update({ ...input, objective: event.target.value });
                }}>
                  <option value="">Choose a learning objective</option>
                  {Object.entries(objectives).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </label>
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
            </>
          )}
        </fieldset>
        {total > 0 && <section className="grid gap-2 border-l-2 border-trust-blue bg-trust-blue/5 p-4 text-sm" aria-live="polite">
          <h2 className="font-heading text-lg font-semibold">Recommended: {Math.ceil(total / 50)} {total <= 50 ? "class" : "classes"} of 50 minutes each.</h2>
          <p>Estimated tutoring time: {total} minutes.</p>
          <p>This is an initial estimate based on the topic, current confidence and preferred challenge. Your tutor may adjust the plan after understanding the student.</p>
          {input.topicIds.length === 1 && total > 50 && <p>This topic may need more than one class. Your first class will begin with the most important concepts and establish the next steps.</p>}
          <p>You are booking one class now. You can book further classes later.</p>
        </section>}
        {(rule || overTime) && <p role="alert" className="text-sm font-semibold text-error">{rule || timeLimitMessage}</p>}
        {id && <details className="parent-details" open={attachments.length ? true : undefined}>
          <summary>Learning materials (optional)</summary>
          <Materials draftId={id} initial={attachments} busy={materialBusy || pending === "continue" || moving} onBusy={setMaterialBusy} />
        </details>}
        {error && <div role="alert" className="grid justify-items-start gap-2">
          <ErrorState title="Changes need attention" message={error} />
          <Button variant="secondary" isLoading={pending !== null} loadingText="Retrying…" onClick={() => void drain()}>Retry save</Button>
        </div>}
        <p role="status" className="text-sm text-text-muted">{pending ? "Saving booking…" : dirty ? "Unsaved changes" : id ? "Draft saved" : ""}</p>
        <Button className="justify-self-start" disabled={materialBusy || pending === "save" || complete || overTime || !!error}
          isLoading={pending === "continue" || moving} loadingText="Saving requirements…" onClick={continueBooking}>Continue to Address &amp; Timing</Button>
      </Card>
    </div>
  );
}
