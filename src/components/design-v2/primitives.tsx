"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils/cn";

const paths = {
  home: "m2 7 6-5 6 5v7H9.5v-4h-3v4H2z",
  book: "M2.5 3h4L8 4.5 9.5 3h4v9h-4L8 13.5 6.5 12h-4zM8 4.5v9",
  arrow: "M3 8h10m-4-4 4 4-4 4",
  back: "M13 8H3m4-4L3 8l4 4",
  check: "m3 8 3 3 7-7",
  search: "M10.5 10.5 14 14M11.5 7A4.5 4.5 0 1 1 2.5 7a4.5 4.5 0 0 1 9 0Z",
  pin: "M12.5 6.5c0 3.2-4.5 7-4.5 7s-4.5-3.8-4.5-7a4.5 4.5 0 1 1 9 0ZM8 6.5h.01",
  calendar: "M3 4.5h10v9H3zM3 7h10M5.5 3v3m5-3v3",
  person: "M11 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM2.5 14a5.5 5.5 0 0 1 11 0",
  match: "M9 4a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM2 13a4.5 4.5 0 0 1 7-3.75m1.5 2.25 1.5 1.5 2.5-3",
  clipboard: "M6 3H4v11h8V3h-2M6 2h4v3H6zM6 8h4M6 11h4",
  message: "M13.5 3h-11v8H5v3l3-3h5.5zM5.5 6h5M5.5 8.5h3",
  file: "M4 2h5l3 3v9H4zM9 2v3h3M6 8h4M6 11h4",
  upload: "M8 10V2m-3 3 3-3 3 3M3 10v4h10v-4",
  target: "M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0ZM11 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM8 8h.01",
  clock: "M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0ZM8 4.5V8l2 1.5",
  retry: "M13 5v4H9m4 0A5 5 0 1 0 11 12",
  close: "m4 4 8 8m0-8-8 8",
  info: "M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0ZM8 7v4m0-6h.01",
} as const;
export type IconName = keyof typeof paths;

export function Icon({ name }: { name: IconName }) {
  return <svg aria-hidden="true" className="v2-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

type ActionProps = Omit<ComponentProps<typeof Button>, "variant" | "children"> & (
  | { look?: "primary" | "secondary" | "text"; icon?: IconName; children: ReactNode }
  | { look: "icon"; icon: IconName; "aria-label": string; children?: never }
);

export function Action({ look = "primary", icon, children, className, type = "button", ...props }: ActionProps) {
  return (
    <Button type={type} variant="ghost" className={cn("v2-action", className)} data-look={look} {...props}>
      {children}{icon && <Icon name={icon} />}
    </Button>
  );
}

type FieldMeta = { label: string; hint?: string; error?: string };

function useField({ id, hint, error }: { id?: string; hint?: string; error?: string }) {
  const generated = useId();
  const control = id ?? generated;
  const description = [hint && control + "-hint", error && control + "-error"].filter(Boolean).join(" ");
  return { id: control, "aria-describedby": description || undefined, "aria-invalid": error ? true : undefined };
}

function FieldWrap({ label, hint, error, id, children }: FieldMeta & { id: string; children: ReactNode }) {
  return (
    <div className="v2-field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && <p id={id + "-hint"} className="v2-small">{hint}</p>}
      {error && <p id={id + "-error"} className="v2-field-error">{error}</p>}
    </div>
  );
}

export function TextField({ label, hint, error, id, ...props }: FieldMeta & ComponentProps<"input">) {
  const attrs = useField({ id, hint, error });
  return <FieldWrap {...{ label, hint, error, id: attrs.id }}><input {...props} {...attrs} /></FieldWrap>;
}

export function SelectField({ label, hint, error, id, children, ...props }: FieldMeta & ComponentProps<"select">) {
  const attrs = useField({ id, hint, error });
  return <FieldWrap {...{ label, hint, error, id: attrs.id }}><select {...props} {...attrs}>{children}</select></FieldWrap>;
}

export function TextArea({ label, hint, error, id, ...props }: FieldMeta & ComponentProps<"textarea">) {
  const attrs = useField({ id, hint, error });
  return <FieldWrap {...{ label, hint, error, id: attrs.id }}><textarea {...props} {...attrs} /></FieldWrap>;
}

export function Choice({ mode = "checkbox", label, detail, leading, appearance = "chip", ...props }: ComponentProps<"input"> & {
  mode?: "checkbox" | "radio"; label: string; detail?: string; leading?: ReactNode; appearance?: "chip" | "row" | "tile";
}) {
  return <label className="v2-choice" data-appearance={appearance}>
    <input type={mode} {...props} />
    {leading}
    <span className="v2-choice-copy"><strong>{label}</strong>{detail && <small>{detail}</small>}</span>
  </label>;
}

export function Document({ title, label, children, action, metadata, className }: {
  title: string; label?: string; children: ReactNode; action?: ReactNode; metadata?: ReactNode; className?: string;
}) {
  const id = useId();
  return <section className={cn("v2-document", className)} aria-labelledby={id}>
    <header className="v2-document-head">{label && <p className="v2-meta">{label}</p>}<h2 id={id}>{title}</h2>{metadata}</header>
    <div className="v2-document-body">{children}</div>
    {action && <div className="v2-document-actions">{action}</div>}
  </section>;
}

export function StepHeader({ current, steps }: { current: number; steps: readonly string[] }) {
  return <div className="v2-step">
    <p className="v2-meta">Step {current + 1} of {steps.length} <span aria-hidden="true">/</span> {steps[current]}</p>
    <ol aria-label="Progress">
      {steps.map((label, index) => <li key={label} aria-current={index === current ? "step" : undefined}
        data-done={index < current || undefined}><span className="v2-sr">{label}{index < current ? ", complete" : ""}</span></li>)}
    </ol>
  </div>;
}

export type Tone = "neutral" | "info" | "success" | "warning" | "danger";

export function Status({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className="v2-status" data-tone={tone}>{tone === "success" ? <Icon name="check" /> : <span className="v2-status-dot" aria-hidden="true" />}{children}</span>;
}

export function Notice({ tone = "info", title, children }: { tone?: Tone; title: string; children?: ReactNode }) {
  return <div className="v2-notice" data-tone={tone} role={tone === "danger" ? "alert" : undefined}>
    <Icon name={tone === "success" ? "check" : "info"} />
    <div><strong>{title}</strong>{children && <div>{children}</div>}</div>
  </div>;
}

export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return <div className="v2-empty"><strong>{title}</strong><p>{children}</p></div>;
}

export function Skeleton({ label }: { label: string }) {
  return <div className="v2-skeleton" role="status">
    <p>{label}</p><div aria-hidden="true"><span /><span /><span /></div>
  </div>;
}

export function ActionBar({ children, summary, sticky = false }: {
  children: ReactNode; summary?: ReactNode; sticky?: boolean;
}) {
  return <div className="v2-actionbar" data-sticky={sticky || undefined}>
    {summary && <div>{summary}</div>}<div className="v2-actionbar-actions">{children}</div>
  </div>;
}

export function RuledList({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={cn("v2-ruled", className)}>{children}</ul>;
}

export function AppointmentHeader({ date, time, subject, status }: {
  date: string; time: string; subject: string; status: ReactNode;
}) {
  return <div className="v2-appointment">
    <div><p className="v2-meta">{subject}</p><p className="v2-appointment-date">{date}</p><p className="v2-small v2-tabular">{time}</p></div>
    {status}
  </div>;
}

export function TutorEvidence({ name, detail }: { name: string; detail: string }) {
  return <div className="v2-tutor">
    <span aria-hidden="true">{name.split(" ").slice(0, 2).map(word => word[0]).join("")}</span>
    <div><strong>{name}</strong><p className="v2-small">{detail}</p></div>
  </div>;
}

export function Receipt({ items, total, reference, status }: {
  items: readonly { label: string; amount: string }[]; total: string; reference?: string; status: ReactNode;
}) {
  return <Document title="Class receipt" label="50-minute home class" className="v2-receipt" metadata={status}>
    <dl className="v2-receipt-lines">
      {items.map(({label, amount}) => <div key={label}><dt>{label}</dt><dd>{amount}</dd></div>)}
      <div className="v2-receipt-total"><dt>Total payable</dt><dd>{total}</dd></div>
    </dl>
    {reference && <p className="v2-meta">Reference {reference}</p>}
  </Document>;
}

export function DateStrip<T extends string>({ dates, active, onSelect }: {
  dates: readonly { label: string; short: string; date: T }[];
  active: T; onSelect: (date: T) => void;
}) {
  return <fieldset className="v2-dates">
    <legend>Choose a date</legend>
    <div>{dates.map(date => <button key={date.date} type="button" aria-label={date.label}
      aria-pressed={date.date === active} onClick={() => onSelect(date.date)}>
      <small>{date.short}</small><strong>{date.date}</strong>
    </button>)}</div>
  </fieldset>;
}
