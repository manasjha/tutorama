"use client";

import { apartments } from "@/lib/constants/serviceArea";
import { pendingApartment, clearIntent } from "@/features/booking/landing-intent";
import { useRouter } from "next/navigation";
import { reviewUrl } from "@/features/checkout/model";
import { useCallback, useEffect, useEffectEvent, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { NavigationLink, useTaskNavigation } from "@/components/layout/NavigationProgress";
import { Action, Choice, Document, Icon, TutorEvidence } from "@/components/design-v2/primitives";
import { bookingStages, Task, TaskActions, useTaskStep } from "@/components/design-v2/task";
import { fieldClass } from "@/features/learning/styles";
import { channels, normalisePhone } from "@/features/support/options";
import { appRoutes } from "@/lib/constants/routes";
import type { Json } from "@/types/database";
import { scheduleBooking } from "./actions";
import type { Address, AssistanceReason, Hold, SchedulingOperation, SchedulingState } from "./model";

const time = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true });
const dateTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
});
const dayName = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
const schedulingStages = ["location", "time", "tutor"] as const;
const heading = "font-heading text-xl font-semibold";
const notices = {
  expired: "This slot is no longer reserved. Please choose an available time.",
  availability_changed: "Your tutor’s availability changed. Please choose an available time.",
  slot_unavailable: "That timing is no longer available. Please choose another time.",
};

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid min-w-0 gap-1 text-sm font-medium">{label}{children}</label>;
}

function AddressEditor({ address, pending, onSave, onCancel, onChange }: {
  address: Address | null; pending: boolean; onSave: (payload: Record<string, Json>) => void; onCancel: () => void; onChange: () => void;
}) {
  const [location, setLocation] = useState({
    pincode: address?.pincode ?? "560102",
    city: address?.city ?? "Bengaluru",
    state: address?.state ?? "Karnataka",
  });

  function updatePincode(pincode: string) {
    if (!/^[0-9]{6}$/.test(pincode) || pincode === location.pincode) return;
    setLocation({ pincode, city: pincode === "560102" ? "Bengaluru" : "", state: pincode === "560102" ? "Karnataka" : "" });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave({ id: address?.id ?? null, ...Object.fromEntries(new FormData(event.currentTarget)) } as Record<string, Json>);
  }

  return (
    <form id="booking-address" className="grid gap-3 border-t border-border-soft pt-3" onSubmit={submit} onChange={onChange}>
      <h3 className="font-semibold">{address ? "Edit address" : "Add an address"}</h3>
      <fieldset className="grid min-w-0 gap-3" disabled={pending}>
        <Field label="Pincode"><input className={fieldClass} name="pincode" defaultValue={address?.pincode ?? "560102"}
          inputMode="numeric" pattern="[0-9]{6}" maxLength={6}
          onBlur={(event) => updatePincode(event.currentTarget.value)} required /></Field>
        <p className="text-sm text-text-muted">Home classes currently serve HSR Layout, Bengaluru (560102). We confirm coverage when you save.</p>
        <Field label="Label"><input className={fieldClass} name="label" defaultValue={address?.label} placeholder="Home" required maxLength={60} /></Field>
        <Field label="Apartment">
          <select className={fieldClass} name="apartment_id" defaultValue={address?.apartment_id ?? pendingApartment()}>
            <option value="">Other / request coverage</option>
            {apartments.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Field>
        <Field label="Address line 1"><input className={fieldClass} name="line1" defaultValue={address?.line1} required maxLength={200} /></Field>
        <Field label="Address line 2 (optional)"><input className={fieldClass} name="line2" defaultValue={address?.line2 ?? ""} maxLength={200} /></Field>
        <Field label="Landmark (optional)"><input className={fieldClass} name="landmark" defaultValue={address?.landmark ?? ""} maxLength={120} /></Field>
        <Field label="City"><input className={fieldClass} name="city" value={location.city}
          onChange={(event) => setLocation({ ...location, city: event.target.value })} required maxLength={80} /></Field>
        <Field label="State"><input className={fieldClass} name="state" value={location.state}
          onChange={(event) => setLocation({ ...location, state: event.target.value })} required maxLength={80} /></Field>
        <Action look="text" className="w-fit" onClick={onCancel}>Cancel address edit</Action>
      </fieldset>
    </form>
  );
}

function AssistanceForm({ reason, hold, pending, email, phone, onSend, onCancel }: {
  reason: AssistanceReason; hold: Hold | null; pending: boolean; email: string; phone: string;
  onSend: (payload: Record<string, Json>) => void; onCancel: () => void;
}) {
  const [channel, setChannel] = useState<keyof typeof channels>("email");
  const formHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    formHeading.current?.focus();
    formHeading.current?.scrollIntoView({ block: "start" });
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const value = String(fields.get("contact") ?? "").trim();
    onSend({
      reason, holdId: hold?.id ?? null,
      channel, contact: channel === "email" ? value : normalisePhone(value),
      remarks: String(fields.get("remarks") ?? ""),
      preferredSlots: fields.getAll("preferredSlot").map(String).filter(Boolean),
    });
  }

  return (
    <Card className="grid min-w-0 gap-3">
      <h2 ref={formHeading} tabIndex={-1} className={heading}>{reason === "alternative_tutor" ? "Request another tutor" :
        reason === "unsupported_area" ? "Request tutoring in your area" : "Get help finding a time"}</h2>
      {reason === "alternative_tutor" && <p className="text-sm">Sending this request releases your current reservation. We’ll include your selected timing.</p>}
      <form className="grid gap-3" onSubmit={submit}>
        <fieldset className="grid min-w-0 gap-3" disabled={pending}>
          {reason === "no_slots" && [1, 2, 3].map((number) => <Field key={number} label={`Preferred time ${number} (IST, optional)`}>
            <input className={`${fieldClass} w-full min-w-0`} type="datetime-local" name="preferredSlot" />
          </Field>)}
          <Field label="Preferred contact method">
            <select className={fieldClass} value={channel} onChange={(event) => setChannel(event.target.value as typeof channel)}>
              {Object.entries(channels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
          <Field label={channel === "email" ? "Email address" : "Phone number"}>
            <input key={channel} className={fieldClass} name="contact" type={channel === "email" ? "email" : "tel"}
              defaultValue={channel === "email" ? email : phone} maxLength={channel === "email" ? 254 : 24} required />
          </Field>
          <Field label="Remarks (optional)"><textarea className={fieldClass} name="remarks" maxLength={500} rows={3} /></Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">Send request</Button><Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
          </div>
        </fieldset>
      </form>
    </Card>
  );
}

function Reservation({ hold, serverNow, pending, onExpire, onExpand, onContinue, onRelease, onAlternative, onBack }: {
  hold: Hold; serverNow: string; pending: boolean;
  onExpire: () => void; onExpand: () => void; onContinue: () => void; onRelease: () => void; onAlternative: () => void; onBack: () => void;
}) {
  const startingSeconds = Math.max(0, Math.ceil((Date.parse(hold.expiresAt) - Date.parse(serverNow)) / 1000));
  const [seconds, setSeconds] = useState(startingSeconds);
  const expired = useRef(false);
  const { tutor } = hold;
  const expire = useEffectEvent(() => onExpire());

  useEffect(() => {
    const start = performance.now();
    const interval = window.setInterval(() => {
      const remaining = Math.max(0, startingSeconds - Math.floor((performance.now() - start) / 1000));
      setSeconds(remaining);
      if (!remaining && !expired.current) {
        expired.current = true;
        expire();
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [startingSeconds]);

  return (
    <div className="grid gap-5">
      <Document title="Recommended tutor">
      <div className="grid min-w-0 gap-3">
      <div className="v2-tutor-summary grid gap-2">
        <TutorEvidence name={tutor.name} detail={[tutor.qualification, tutor.institution].filter(Boolean).join(", ")} />
        {!!tutor.assignments.length && <p className="flex items-center gap-2 text-sm"><Icon name="book" />
          {[...new Set(tutor.assignments.map(({ subject }) => subject))].join(" · ")}
        </p>}
        {tutor.languages.length > 0 && <p className="text-sm text-text-muted">{tutor.languages.join(" / ")}</p>}
      </div>
      <p className="flex items-center gap-2 text-sm"><Icon name="calendar" /> {dateTime.format(new Date(hold.start))} to {time.format(new Date(hold.end))} IST</p>
      <p role="timer" aria-live="off" className="flex items-center gap-2 font-semibold"><Icon name="clock" /> Time remaining {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</p>
      <p role="status" className="text-sm">
        {seconds === 0 ? notices.expired : seconds < 120 ? "Your reservation will expire soon." : "Your slot is temporarily reserved."}
      </p>
      <details onToggle={(event) => { if (event.currentTarget.open) onExpand(); }} className="parent-details text-sm">
        <summary>View tutor profile</summary>
        <p>Available for the timing you selected and eligible for your student’s curriculum and subject.</p>
        {tutor.challengeFit && <p>Supports the challenge level you selected.</p>}
        {tutor.continuity && <p>Has taught your student in this subject before.</p>}
        {tutor.bio && <p>{tutor.bio}</p>}
        {tutor.teachingApproach && <p>{tutor.teachingApproach}</p>}
        <ul className="list-disc pl-5">
          {tutor.assignments.map(({ board, grade, subject }) =>
            <li key={`${board}-${grade}-${subject}`}>{board} Class {grade} · {subject}</li>)}
        </ul>
      </details>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={pending || seconds === 0} onClick={onAlternative}>Request another tutor</Button>
        <Button variant="ghost" disabled={pending || seconds === 0} onClick={onRelease}>Release slot</Button>
      </div>
      </div>
      </Document>
      <TaskActions back={onBack} disabled={pending}>
        <Action icon="arrow" disabled={seconds === 0} isLoading={pending} loadingText="Updating…" onClick={onContinue}>Review booking</Action>
      </TaskActions>
    </div>
  );
}

export function SchedulingForm({ draftId, initial, defaultEmail, defaultPhone, checkoutAvailable, requested }: {
  draftId: string; initial: SchedulingState; defaultEmail: string; defaultPhone: string; checkoutAvailable: boolean; requested?: string;
}) {
  const [requestedApartment, setRequestedApartment] = useState("");
  const [state, setState] = useState(initial);
  const [editor, setEditor] = useState<Address | null | undefined>(undefined);
  const [assistance, setAssistance] = useState<AssistanceReason | null>(null);
  const [responseBy, setResponseBy] = useState<string | null>(null);
  const router = useRouter();
  const navigate = useTaskNavigation();
  const [moving, setMoving] = useState(false);
  const [editorDirty, setEditorDirty] = useState(false);
  const [addressChoice, setAddressChoice] = useState(initial.addressId);
  const [timeChoice, setTimeChoice] = useState<string | null>(initial.hold?.start ?? null);
  const [initialStage] = useState<(typeof schedulingStages)[number]>(() => requested === "location" || !initial.covered ? "location"
    : initial.hold && requested !== "time" ? "tutor" : "time");
  const [current, move] = useTaskStep(initialStage, schedulingStages, next =>
    next === "location" || (state.covered && (next === "time" || !!state.hold)));
  const stage = current === "tutor" && !state.hold ? state.covered ? "time" : "location"
    : current === "time" && !state.covered ? "location" : current;
  const [selectedDay, setSelectedDay] = useState(() =>
    initial.hold ? dayKey.format(new Date(initial.hold.start)) : "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [requiresLearningReview, setRequiresLearningReview] = useState(false);
  const feedback = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (error || responseBy) {
      feedback.current?.focus();
      feedback.current?.scrollIntoView({ block: "center" });
    }
  }, [error, responseBy]);
  const busy = useRef(false);
  const refreshDue = useRef(false);
  const receipt = useRef<{ signature: string; id: string } | null>(null);
  const seen = useRef(new Set<string>());

  const view = useCallback((event: string) => {
    if (event !== "tutor_profile_expanded" && seen.current.has(event)) return;
    seen.current.add(event);
    void scheduleBooking(draftId, "view", { event }).catch(() => {});
  }, [draftId]);

  useEffect(() => { view("address_step_viewed"); }, [view]);
  const showRequest = useEffectEvent(() => {
    const id = pendingApartment();
    if (id) {
      setRequestedApartment(id);
      if (stage !== "location") move("location");
    }
  });
  useEffect(() => {
    const timer = setTimeout(showRequest, 0);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => { if (stage === "time") view("scheduling_viewed"); }, [stage, view]);

  const run = useCallback(async function update(operation: SchedulingOperation, payload: Record<string, Json> = {}) {
    if (moving) return null;
    if (busy.current) {
      if (operation === "state") refreshDue.current = true;
      return;
    }
    busy.current = true;
    setPending(true);
    setError("");
    setRequiresLearningReview(false);
    const signature = JSON.stringify([operation, payload]);
    if (operation !== "state" && receipt.current?.signature !== signature) {
      receipt.current = { signature, id: crypto.randomUUID() };
    }
    try {
      const request = operation === "state" ? payload : { ...payload, requestId: receipt.current?.id };
      const result = await scheduleBooking(draftId, operation, request);
      if (!result.state) {
        setRequiresLearningReview(!!result.requiresLearningReview);
        setError(result.error ?? "Try again in a moment.");
        return;
      }
      if (operation !== "state") receipt.current = null;
      setState(result.state);
      if (operation === "save_address") {
        setEditor(undefined);
        setEditorDirty(false);
      }
      if (operation === "save_address" || operation === "select_address") {
        setAssistance(null);
        setSelectedDay("");
        setTimeChoice(result.state.hold?.start ?? null);
        setAddressChoice(result.state.addressId);
      }
      if (operation === "reserve" && !result.state.hold) setTimeChoice(null);
      if (operation === "release" || operation === "assist" || (operation === "state" && !result.state.hold && result.state.notice)) {
        setTimeChoice(null);
      }
      if (operation === "assist" && result.state.responseBy) {
        setResponseBy(result.state.responseBy);
        setAssistance(null);
      }
      if (operation === "handoff" && result.state.handoff) {
        setMoving(true);
        const href = reviewUrl(draftId, result.state.handoff.id);
        if (navigate) navigate(href);
        else router.push(href);
      }
      return result.state;
    } catch {
      setError("We couldn’t confirm this update. Your entries are still here. Try again.");
    } finally {
      busy.current = false;
      setPending(false);
      if (refreshDue.current) {
        refreshDue.current = false;
        void update("state");
      }
    }
  }, [draftId, moving, navigate, router]);

  const reload = useCallback(() => { void run("state"); }, [run]);
  const days = Array.from({ length: 7 }, (_, index) => {
    const instant = new Date(`${state.today}T00:00:00Z`);
    instant.setUTCDate(instant.getUTCDate() + index + 1);
    return { key: dayKey.format(instant), label: dayName.format(instant) };
  });
  const available = state.slots.find((slot) => slot.available);
  const day = days.some((item) => item.key === selectedDay) ? selectedDay :
    available ? dayKey.format(new Date(available.start)) : days[0].key;
  const slots = state.slots.filter((slot) => dayKey.format(new Date(slot.start)) === day);
  const hold = state.hold;
  const selectedSlot = state.slots.find(slot => slot.start === timeChoice && (slot.available || hold?.start === slot.start));
  const [allDates, setAllDates] = useState(false);
  const firstDate = Math.max(0, Math.min(days.findIndex(date => date.key === day) - 1, days.length - 4));
  const dates = allDates ? days : days.slice(firstDate, firstDate + 4);

  function cancelAddress() {
    if (editorDirty && !window.confirm("Discard the address changes you haven’t saved?")) return;
    setEditor(undefined);
    setEditorDirty(false);
  }

  function back() {
    setError("");
    setAssistance(null);
    if (editor !== undefined) return cancelAddress();
    if (stage === "tutor") return move("time", true);
    if (stage === "time") return move("location", true);
    const href = `${appRoutes.scheduleClass}?edit=review`;
    if (navigate) navigate(href);
    else router.push(href);
  }

  async function saveAddress(payload: Record<string, Json>) {
    if (requestedApartment && payload.apartment_id !== requestedApartment &&
      !window.confirm("Use this apartment instead of your landing page choice?")) return;
    const result = await run("save_address", payload);
    if (result) { clearIntent(); setRequestedApartment(""); }
    if (result?.covered && (payload.id === null || payload.id === result.addressId)) move("time");
  }

  async function confirmAddress() {
    if (!addressChoice) return;
    if (requestedApartment && state.addresses.find(a => a.id === addressChoice)?.apartment_id !== requestedApartment &&
      !window.confirm("Use this saved address instead of your landing page choice?")) return;
    const result = addressChoice === state.addressId ? state : await run("select_address", { id: addressChoice });
    if (result?.covered) { clearIntent(); setRequestedApartment(""); move("time"); }
  }

  async function confirmTime() {
    if (!selectedSlot) return;
    if (hold?.start === selectedSlot.start) return move("tutor");
    const result = await run("reserve", { start: selectedSlot.start, addressId: state.addressId, revision: state.revision });
    if (result?.hold?.start === selectedSlot.start) move("tutor");
  }

  const title = stage === "location" ? "Where should the class take place?"
    : stage === "time" ? "When works for you?" : "Meet your recommended tutor";
  return (
    <Task stage={schedulingStages.indexOf(stage) + 1} stages={bookingStages} title={title}
      description={stage === "time" ? "50-minute home class · Indian Standard Time" : undefined}
      exit={appRoutes.dashboard} dirty={editorDirty} pending={pending || moving}>
      {error && <div className="grid justify-items-start gap-2">
        <p ref={feedback} tabIndex={-1} role="alert" className="border-l-2 border-error pl-3 text-sm text-error">{error}</p>
        {requiresLearningReview
          ? <NavigationLink href={`${appRoutes.scheduleClass}?edit=review`} className="parent-link">Review learning requirements</NavigationLink>
          : <Action look="text" disabled={pending} onClick={reload}>Check latest booking state</Action>}
      </div>}
      {state.notice && <p role="status" className="border-l-2 border-trust-blue pl-3 text-sm">{notices[state.notice]}</p>}
      <p role="status" className="sr-only">{pending ? "Updating booking…" : moving ? "Opening review…" : ""}</p>
      {responseBy && <Card><p ref={error ? undefined : feedback} tabIndex={-1} role="status">We’ll get back to you within 24 hours, by {dateTime.format(new Date(responseBy))} IST.</p>
        <NavigationLink href={`${appRoutes.help}#contact`} className="parent-link">Contact Tutorama</NavigationLink>
      </Card>}
      {!checkoutAvailable && <p className="border-l-2 border-warning pl-3 text-sm">
        Online checkout is currently unavailable. <NavigationLink className="parent-link" href={`${appRoutes.help}#contact`}>Get booking help</NavigationLink>
      </p>}
      {stage === "location" && <>
        <div className="v2-task-action-content grid content-start gap-4">
          {requestedApartment && <p>Requested apartment: {apartments.find(a => a.id === requestedApartment)?.name}. Confirm your full address below.</p>}
          {hold && <p className="text-sm text-text-muted">Changing the class address releases your reserved time and tutor recommendation. You can keep this address and continue.</p>}
          {!!state.addresses.length && <ul className="v2-card-choices grid gap-2" aria-label="Saved class addresses">
            {state.addresses.map(address => <li key={address.id} className="flex min-w-0 items-start gap-2">
              <div className="min-w-0 flex-1">
                <Choice label={`${address.label} · ${address.pincode}`} appearance="row" mode="radio" name="booking-address-choice"
                  disabled={pending || editor !== undefined} checked={addressChoice === address.id} onChange={() => setAddressChoice(address.id)}
                  detail={[apartments.find(a => a.id === address.apartment_id)?.name, address.line1, address.line2, address.landmark, address.city, address.state].filter(Boolean).join(", ")} />
              </div>
              <Action look="text" disabled={pending || editor !== undefined} aria-label={`Edit ${address.label}`} onClick={() => setEditor(address)}>Edit</Action>
            </li>)}
          </ul>}
          {editor !== undefined
            ? <AddressEditor key={editor?.id ?? "new"} address={editor} pending={pending} onChange={() => setEditorDirty(true)}
                onSave={payload => void saveAddress(payload)} onCancel={cancelAddress} />
            : <Action className="justify-self-start" look="secondary" disabled={pending} onClick={() => setEditor(null)}>Add address</Action>}
          {state.addressId && !state.covered && <div className="grid justify-items-start gap-2">
            <p>This address is outside confirmed coverage or needs verification. Edit the address or ask Tutorama to check availability.</p>
            <Action look="text" disabled={pending} onClick={() => setAssistance("unsupported_area")}>Request tutoring in your area</Action>
          </div>}
        </div>
        {assistance === "unsupported_area" && <AssistanceForm reason={assistance} hold={null} pending={pending}
          email={defaultEmail} phone={defaultPhone} onSend={payload => void run("assist", { ...payload, addressId: state.addressId, revision: state.revision })}
          onCancel={() => setAssistance(null)} />}
        <TaskActions back={back} disabled={pending}>
          {editor !== undefined
            ? <Action type="submit" form="booking-address" icon="arrow" isLoading={pending} loadingText="Checking address…">Save address</Action>
            : <Action icon="arrow" disabled={!addressChoice || (state.addressId === addressChoice && !state.covered)}
                isLoading={pending} loadingText="Checking address…" onClick={() => void confirmAddress()}>Use this address</Action>}
        </TaskActions>
      </>}
      {stage === "time" && <>
        <div className="v2-task-action-content grid content-start gap-4" aria-busy={pending}>
          {hold && <p className="text-sm text-text-muted">Choosing a different time replaces your current reservation and may change the recommended tutor.</p>}
          <div role="group" aria-label="Class date" className="v2-timetable-dates">
            {dates.map(item => <Action key={item.key} look="secondary" aria-pressed={item.key === day} disabled={pending}
              onClick={() => setSelectedDay(item.key)}>{item.label}</Action>)}
          </div>
          {dates.length < days.length && <Action className="w-fit" look="text" onClick={() => setAllDates(true)}>See all seven dates</Action>}
          <p className="v2-meta" aria-live="polite">{days.find(item => item.key === day)?.label} · Start times in IST</p>
          {slots.length > 0 && <fieldset className="v2-timetable-slots">
            <legend className="sr-only">Class time</legend>
            {slots.map(slot => <Choice key={slot.start} appearance="tile" mode="radio" name="booking-time"
              label={time.format(new Date(slot.start))} detail={hold?.start === slot.start ? "Reserved" : slot.available ? undefined : "Unavailable"}
              checked={timeChoice === slot.start} disabled={pending || (!slot.available && hold?.start !== slot.start)}
              onChange={() => setTimeChoice(slot.start)} />)}
          </fieldset>}
          {!slots.some(slot => slot.available || hold?.start === slot.start) && <p role="status">No tutor is available on this date.</p>}
          {selectedSlot && <p role="status" className="text-sm font-semibold text-trust-blue">
            {hold?.start === selectedSlot.start ? "Reserved" : "Selected"} · {dateTime.format(new Date(selectedSlot.start))} IST
          </p>}
          <div className="flex flex-wrap gap-2">
            <Action look="text" disabled={pending} onClick={() => setAssistance("no_slots")}>Get help finding a time</Action>
            <Action look="text" disabled={pending} onClick={reload}>Refresh availability</Action>
          </div>
        </div>
        {assistance === "no_slots" && <AssistanceForm reason={assistance} hold={hold} pending={pending}
          email={defaultEmail} phone={defaultPhone} onSend={payload => void run("assist", { ...payload, addressId: state.addressId, revision: state.revision })}
          onCancel={() => setAssistance(null)} />}
        <TaskActions back={back} disabled={pending}>
          <Action icon="arrow" disabled={!selectedSlot} isLoading={pending} loadingText="Checking availability…" onClick={() => void confirmTime()}>Select this time</Action>
        </TaskActions>
      </>}
      {stage === "tutor" && hold && <>
        {assistance === "alternative_tutor" && <AssistanceForm reason={assistance} hold={hold} pending={pending}
          email={defaultEmail} phone={defaultPhone} onSend={payload => void run("assist", { ...payload, addressId: state.addressId, revision: state.revision })}
          onCancel={() => setAssistance(null)} />}
        <Reservation key={hold.id} hold={hold} serverNow={state.serverNow} pending={pending || moving}
          onExpire={reload} onExpand={() => view("tutor_profile_expanded")} onBack={back}
          onRelease={() => void run("release", { holdId: hold.id })} onAlternative={() => setAssistance("alternative_tutor")}
          onContinue={() => void run("handoff", { holdId: hold.id })} />
      </>}
    </Task>
  );
}
