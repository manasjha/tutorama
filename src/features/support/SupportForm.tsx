"use client";

import { useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { fieldClass } from "@/features/learning/styles";

import { submitSupport } from "./actions";
import { categories, channels } from "./options";

export function SupportForm({ email, savedPhone }: { email?: string; savedPhone?: string }) {
  const [channel, setChannel] = useState("");
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef<string | null>(null);
  const sending = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      requestId.current ??= crypto.randomUUID();
      const result = await submitSupport(requestId.current, form);
      if (result) setError(result);
      else setSubmitted(true);
    } catch {
      setError("We could not submit your request. Your message has been retained. Please try again.");
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  return (
    <section id="contact" aria-labelledby="contact-heading">
      <Card className="grid gap-3">
        <h2 id="contact-heading" className="font-heading text-xl font-semibold">Contact Tutorama</h2>
        {submitted ? (
          <p role="status">Your request has been submitted. The Tutorama team will get back to you.</p>
        ) : (
          <form className="grid gap-4" onSubmit={submit} aria-busy={pending} aria-describedby={error ? "support-error" : undefined}>
            <fieldset className="grid min-w-0 gap-4" disabled={pending}>
              <label className="grid gap-1.5 text-sm font-semibold">
                Contact category
                <select name="category" className={fieldClass} defaultValue="" required>
                  <option value="">Select a category</option>
                  {Object.entries(categories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-semibold">
                Message
                <textarea name="message" className={fieldClass} rows={4} required aria-describedby="support-message-hint" />
              </label>
              <p id="support-message-hint" className="text-sm text-text-muted">10 to 2,000 characters.</p>
              <label className="grid gap-1.5 text-sm font-semibold">
                Preferred response channel
                <select name="channel" className={fieldClass} value={channel} onChange={(event) => setChannel(event.target.value)} required>
                  <option value="">Select a channel</option>
                  {Object.entries(channels).map(([key, label]) => <option key={key} value={key} disabled={key === "email" && !email}>{label}</option>)}
                </select>
              </label>
              {channel === "email" && <p className="break-words text-sm text-text-muted">We’ll reply to your verified account email, {email}.</p>}
              {(channel === "call" || channel === "whatsapp") && (
                <label className="grid gap-1.5 text-sm font-semibold">
                  Callback number
                  <input name="phone" type="tel" autoComplete="tel" className={fieldClass} defaultValue={savedPhone} required />
                </label>
              )}
            </fieldset>
            {error && <p className="text-sm font-semibold text-error" id="support-error" role="alert">{error}</p>}
            <p className="sr-only" role="status">{pending ? "Submitting your request…" : ""}</p>
            <Button className="justify-self-start" disabled={pending} type="submit">{pending ? "Submitting your request…" : "Submit request"}</Button>
          </form>
        )}
      </Card>
    </section>
  );
}
