"use client";

import { useRouter } from "next/navigation";
import { reviewUrl } from "@/features/checkout/model";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { NavigationLink } from "@/components/layout/NavigationProgress";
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
const heading = "font-heading text-xl font-semibold";
const notices = {
  expired: "This slot is no longer reserved. Please choose an available time.",
  availability_changed: "Your tutor’s availability changed. Please choose an available time.",
  slot_unavailable: "That timing is no longer available. Please choose another time.",
};

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid min-w-0 gap-1 text-sm font-medium">{label}{children}</label>;
}

function AddressEditor({ address, pending, onSave, onCancel }: {
  address: Address | null; pending: boolean; onSave: (payload: Record<string, Json>) => void; onCancel: () => void;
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
    <form className="grid gap-3 border-t border-border-soft pt-3" onSubmit={submit}>
      <h3 className="font-semibold">{address ? "Edit address" : "Add an address"}</h3>
      <fieldset className="grid min-w-0 gap-3" disabled={pending}>
        <Field label="Pincode"><input className={fieldClass} name="pincode" defaultValue={address?.pincode ?? "560102"}
          inputMode="numeric" pattern="[0-9]{6}" maxLength={6}
          onBlur={(event) => updatePincode(event.currentTarget.value)} required /></Field>
        <p className="text-sm text-text-muted">Home classes currently serve HSR Layout, Bengaluru (560102). We confirm coverage when you save.</p>
        <Field label="Label"><input className={fieldClass} name="label" defaultValue={address?.label} placeholder="Home" required maxLength={60} /></Field>
        <Field label="Address line 1"><input className={fieldClass} name="line1" defaultValue={address?.line1} required maxLength={200} /></Field>
        <Field label="Address line 2 (optional)"><input className={fieldClass} name="line2" defaultValue={address?.line2 ?? ""} maxLength={200} /></Field>
        <Field label="Landmark (optional)"><input className={fieldClass} name="landmark" defaultValue={address?.landmark ?? ""} maxLength={120} /></Field>
        <Field label="City"><input className={fieldClass} name="city" value={location.city}
          onChange={(event) => setLocation({ ...location, city: event.target.value })} required maxLength={80} /></Field>
        <Field label="State"><input className={fieldClass} name="state" value={location.state}
          onChange={(event) => setLocation({ ...location, state: event.target.value })} required maxLength={80} /></Field>
        <div className="flex flex-wrap gap-2">
          <Button type="submit">Save address</Button><Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        </div>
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

function Reservation({ hold, serverNow, pending, onExpire, onExpand, onContinue, onRelease, onAlternative }: {
  hold: Hold; serverNow: string; pending: boolean;
  onExpire: () => void; onExpand: () => void; onContinue: () => void; onRelease: () => void; onAlternative: () => void;
}) {
  const startingSeconds = Math.max(0, Math.ceil((Date.parse(hold.expiresAt) - Date.parse(serverNow)) / 1000));
  const [seconds, setSeconds] = useState(startingSeconds);
  const expired = useRef(false);
  const { tutor } = hold;

  useEffect(() => {
    const start = performance.now();
    const interval = window.setInterval(() => {
      const remaining = Math.max(0, startingSeconds - Math.floor((performance.now() - start) / 1000));
      setSeconds(remaining);
      if (!remaining && !expired.current) {
        expired.current = true;
        onExpire();
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [startingSeconds, onExpire]);

  return (
    <Card className="parent-entry grid min-w-0 gap-3">
      <p className="parent-meta parent-section-label">Tutor recommendation</p>
      <h2 className={heading}>Meet your recommended tutor</h2>
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-trust-blue/10 font-bold text-trust-blue" aria-hidden="true">
          {tutor.name.split(" ").map((name) => name.charAt(0)).slice(0, 2).join("")}
        </span>
        <div className="min-w-0 break-words">
          <h3 className="font-semibold">{tutor.name}</h3>
          <p className="text-sm text-text-muted">{[tutor.qualification, tutor.institution].filter(Boolean).join(", ")}</p>
          <p className="text-sm text-text-muted">{tutor.languages.join(" / ")}</p>
        </div>
      </div>
      <p className="text-sm">{dateTime.format(new Date(hold.start))} to {time.format(new Date(hold.end))} IST</p>
      <p role="timer" aria-live="off" className="font-semibold">Time remaining {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</p>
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
        <Button disabled={pending || seconds === 0} onClick={onContinue}>Continue to review</Button>
        <Button variant="secondary" disabled={pending || seconds === 0} onClick={onAlternative}>Request another tutor</Button>
        <Button variant="ghost" disabled={pending || seconds === 0} onClick={onRelease}>Release slot</Button>
      </div>
    </Card>
  );
}

export function SchedulingForm({ draftId, initial, defaultEmail, defaultPhone, checkoutAvailable }: {
  draftId: string; initial: SchedulingState; defaultEmail: string; defaultPhone: string; checkoutAvailable: boolean;
}) {
  const [state, setState] = useState(initial);
  const [editor, setEditor] = useState<Address | null | undefined>(undefined);
  const [assistance, setAssistance] = useState<AssistanceReason | null>(null);
  const [responseBy, setResponseBy] = useState<string | null>(null);
  const router = useRouter();
  const [selectedDay, setSelectedDay] = useState(() =>
    initial.hold ? dayKey.format(new Date(initial.hold.start)) : "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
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
  useEffect(() => { if (state.covered) view("scheduling_viewed"); }, [state.covered, view]);

  const run = useCallback(async function update(operation: SchedulingOperation, payload: Record<string, Json> = {}) {
    if (busy.current) {
      if (operation === "state") refreshDue.current = true;
      return;
    }
    busy.current = true;
    setPending(true);
    setError("");
    const signature = JSON.stringify([operation, payload]);
    if (operation !== "state" && receipt.current?.signature !== signature) {
      receipt.current = { signature, id: crypto.randomUUID() };
    }
    try {
      const request = operation === "state" ? payload : { ...payload, requestId: receipt.current?.id };
      const result = await scheduleBooking(draftId, operation, request);
      if (!result.state) {
        setError(result.error ?? "Try again in a moment.");
        return;
      }
      if (operation !== "state") receipt.current = null;
      setState(result.state);
      if (operation === "save_address") setEditor(undefined);
      if (operation === "save_address" || operation === "select_address") {
        setAssistance(null);
        setSelectedDay("");
      }
      if (operation === "assist" && result.state.responseBy) {
        setResponseBy(result.state.responseBy);
        setAssistance(null);
      }
      if (operation === "handoff" && result.state.handoff) router.push(reviewUrl(draftId, result.state.handoff.id));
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
  }, [draftId, router]);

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

  return (
    <div className="grid w-full min-w-0 max-w-3xl gap-4" aria-busy={pending}>
      {error && <p ref={feedback} tabIndex={-1} role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {state.notice && <p role="status" className="rounded-lg bg-trust-blue/5 p-3 text-sm">{notices[state.notice]}</p>}
      {pending && <p role="status" className="text-sm text-text-muted">Updating booking…</p>}
      {responseBy && <Card><p ref={error ? undefined : feedback} tabIndex={-1} role="status">We’ll get back to you within 24 hours, by {dateTime.format(new Date(responseBy))} IST.</p>
        <NavigationLink href={`${appRoutes.help}#contact`} className="mt-2 inline-flex min-h-11 items-center font-semibold text-trust-blue underline">Contact Tutorama</NavigationLink>
      </Card>}
      {!checkoutAvailable && <p className="border-l-2 border-warning pl-3 text-sm">
        Online checkout is currently unavailable. <NavigationLink className="parent-link" href={`${appRoutes.help}#contact`}>Get booking help</NavigationLink>
      </p>}
      <Card className="grid min-w-0 gap-3">
        <h2 className={heading}>Class address</h2>
        {state.addresses.map((address) => (
          <div key={address.id} className="grid min-w-0 gap-1 border-b border-border-soft pb-3">
            <p className="break-words font-semibold">{address.label} · {address.pincode}</p>
            <p className="break-words text-sm text-text-muted">
              {[address.line1, address.line2, address.landmark, address.city, address.state].filter(Boolean).join(", ")}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" disabled={pending} aria-pressed={state.addressId === address.id}
                aria-label={`Select ${address.label}`} onClick={() => void run("select_address", { id: address.id })}>
                {state.addressId === address.id ? "Selected" : "Select address"}
              </Button>
              <Button variant="ghost" disabled={pending} aria-label={`Edit ${address.label}`} onClick={() => setEditor(address)}>Edit</Button>
            </div>
          </div>
        ))}
        {editor !== undefined
          ? <AddressEditor key={editor?.id ?? "new"} address={editor} pending={pending}
              onSave={(payload) => void run("save_address", payload)} onCancel={() => setEditor(undefined)} />
          : <Button className="justify-self-start" variant="secondary" disabled={pending} onClick={() => setEditor(null)}>Add address</Button>}
      </Card>
      {state.addressId && !state.covered && <Card className="grid gap-3">
        <p>We do not currently serve this pincode. Request tutoring in your area.</p>
        <Button className="justify-self-start" disabled={pending} onClick={() => setAssistance("unsupported_area")}>Request tutoring in your area</Button>
      </Card>}
      {hold && <Reservation key={`${hold.id}:${state.serverNow}`} hold={hold} serverNow={state.serverNow} pending={pending}
        onExpire={reload} onExpand={() => view("tutor_profile_expanded")}
        onRelease={() => void run("release", { holdId: hold.id })} onAlternative={() => setAssistance("alternative_tutor")}
        onContinue={() => void run("handoff", { holdId: hold.id })} />}
      {assistance && (assistance !== "alternative_tutor" || hold) &&
        <AssistanceForm key={assistance} reason={assistance} hold={hold} pending={pending}
          email={defaultEmail} phone={defaultPhone} onSend={(payload) => void run("assist", { ...payload, addressId: state.addressId, revision: state.revision })} onCancel={() => setAssistance(null)} />}
      {state.covered && <Card className="grid min-w-0 gap-3">
        <h2 className={heading}>Choose a date and time</h2>
        <p className="text-sm text-text-muted">Next 7 days · 50-minute class · Indian Standard Time</p>
        <div role="group" aria-label="Class date" className="flex min-w-0 flex-wrap gap-2">
          {days.map((item) => <Button key={item.key} className="parent-choice px-2.5" variant={item.key === day ? "primary" : "secondary"}
            aria-pressed={item.key === day} disabled={pending} onClick={() => setSelectedDay(item.key)}>{item.label}</Button>)}
        </div>
        <p className="parent-meta" aria-live="polite">{days.find(item => item.key === day)?.label} · Start times in IST</p>
        {slots.length > 0 && <div role="group" aria-label="Class time" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {slots.map((slot) => <Button key={slot.start} variant={hold?.start === slot.start ? "primary" : "secondary"} disabled={pending || !slot.available}
            aria-pressed={hold?.start === slot.start} onClick={() => void run("reserve", { start: slot.start, addressId: state.addressId, revision: state.revision })}>{time.format(new Date(slot.start))}</Button>)}
        </div>}
        {!slots.some((slot) => slot.available) && <p role="status">No tutor is available for these timings right now.</p>}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={pending} onClick={() => setAssistance("no_slots")}>Get help finding a time</Button>
          <Button variant="ghost" disabled={pending} onClick={reload}>Refresh availability</Button>
        </div>
      </Card>}
    </div>
  );
}
