import { Icon } from "@/components/design-v2/primitives";
import { NavigationLink } from "@/components/layout/NavigationProgress";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatClassTime } from "@/lib/utils/class-time";
import type { ClassSession } from "./class-types";

export function classNextStep(lesson: ClassSession) {
  if (lesson.status === "tutor_assignment_pending") return "Tutorama is working on the tutor assignment. Contact Help if you have a question.";
  if (lesson.status === "class_cancelled") return "This class will not take place. Contact Help for assistance or book another class.";
  if (lesson.status === "class_rescheduled") return "Review the updated time. Contact Help if it no longer works for you.";
  if (!lesson.scheduled_start_at) return "A time has not been confirmed. Contact Help for the latest information.";
  return null;
}

export function ClassRecords({ lessons }: { lessons: ClassSession[] }) {
  return <ul className="parent-class-records">
    {lessons.map(lesson => <li key={lesson.id} className="grid min-w-0 gap-1 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-sm text-text-muted"><Icon name="calendar" />{formatClassTime(lesson.scheduled_start_at, lesson.scheduled_end_at) ?? "Time to be confirmed"}</p>
        <NavigationLink className="inline-flex min-h-11 items-center font-bold text-trust-blue" href={`/classes/${lesson.id}`}>
          {lesson.subject_snapshot} class
        </NavigationLink>
        {lesson.topic_text && <p className="text-sm text-text-muted">{lesson.topic_text}</p>}
      </div>
      <div className="w-fit"><StatusBadge status={lesson.status} /></div>
    </li>)}
  </ul>;
}
