import type { ClassStatus } from "@/lib/constants/statuses";
import type { Tone } from "@/components/design-v2/primitives";

export const exampleStudent = "Mira Rao";
export const sampleTutor = "Asha Menon";
export const longName = "Mira Ananya Venkataraman Srinivasan";
export const introductoryQuote = {
  duration: "50 minutes",
  regular: "₹499",
  first: "₹199",
  discount: "−₹300",
} as const;

export const topics = [
  { id: "linear", name: "Linear Equations in One Variable", area: "Algebra" },
  { id: "rational", name: "Rational Numbers", area: "Number systems" },
  { id: "quad", name: "Understanding Quadrilaterals", area: "Geometry" },
  { id: "square", name: "Squares and Square Roots", area: "Number systems" },
  { id: "cube", name: "Cubes and Cube Roots", area: "Number systems" },
] as const;
export const longTopic = { id: "long", name: "Solving linear equations with variables on both sides and interpreting multi-step word problems", area: "Synthetic long-label example" } as const;

export const dates = [
  { label: "Friday, 18 December", short: "Fri", date: "18" },
  { label: "Saturday, 19 December", short: "Sat", date: "19" },
  { label: "Sunday, 20 December", short: "Sun", date: "20" },
  { label: "Monday, 21 December", short: "Mon", date: "21" },
] as const;
export type DateValue = typeof dates[number]["date"];
export type Slot = { time: string; available: boolean };
export const slots: Record<DateValue, readonly Slot[]> = {
  "18": [{ time: "4:00 pm", available: true }, { time: "5:30 pm", available: true }, { time: "6:30 pm", available: false }],
  "19": [{ time: "10:00 am", available: true }, { time: "11:00 am", available: false }, { time: "4:00 pm", available: true }],
  "20": [{ time: "10:00 am", available: false }, { time: "2:30 pm", available: false }, { time: "5:30 pm", available: false }],
  "21": [{ time: "4:00 pm", available: true }, { time: "5:30 pm", available: true }, { time: "6:30 pm", available: true }],
};
export type ClassRecord = Readonly<{ subject: string; topic: string; date: string; time: string; tutor?: string; status: ClassStatus }>;

export const nextClass: ClassRecord = {
  subject: "Maths", topic: topics[0].name, date: "Fri, 18 Dec", time: "5:30–6:20 pm IST", tutor: sampleTutor, status: "tutor_assigned",
};
export const pastClasses: readonly ClassRecord[] = [
  { subject: "Maths", topic: "Squares and Square Roots", date: "Wed, 16 Dec", time: "5:30 pm IST", status: "class_completed" },
  { subject: "Science", topic: "Force and Pressure", date: "Tue, 15 Dec", time: "4:00 pm IST", status: "class_rescheduled" },
  { subject: "Maths", topic: "Rational Numbers", date: "Mon, 14 Dec", time: "5:30 pm IST", status: "class_cancelled" },
];

export const classPresentation: Partial<Record<ClassStatus, { label: string; tone: Tone }>> = {
  tutor_assigned: { label: "Tutor assigned", tone: "success" },
  tutor_assignment_pending: { label: "Awaiting tutor assignment", tone: "warning" },
  class_completed: { label: "Completed", tone: "success" },
  class_rescheduled: { label: "Rescheduled", tone: "info" },
  class_cancelled: { label: "Cancelled", tone: "danger" },
};
