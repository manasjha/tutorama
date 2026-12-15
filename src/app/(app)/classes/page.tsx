import { ClassRecords } from "@/features/classes/ClassRecords";
import { PaymentRecovery } from "@/features/checkout/Recovery";
import { parentIntents } from "@/features/checkout/service";
import { primaryLink } from "@/features/learning/styles";
import { NavigationLink } from "@/components/layout/NavigationProgress";

import { PageShell } from "@/components/layout/PageShell";
import { Card } from "@/components/ui/Card";
import { requireCompletedOnboarding } from "@/features/auth/route-gates";
import { getClassesForParent } from "@/features/classes/class-service";
import { LearningLink, LearningView } from "@/features/learning/Tracking";
import { appRoutes } from "@/lib/constants/routes";

export default async function ClassesPage() {
  const { user, supabase } = await requireCompletedOnboarding();
  const [classes, intents] = await Promise.all([getClassesForParent(user.id, supabase), parentIntents(user.id)]);
  const groups = [
    { title: "Tutor matching", lessons: classes.filter(lesson => lesson.status === "tutor_assignment_pending") },
    { title: "Upcoming", lessons: classes.filter(lesson => ["class_scheduled", "class_rescheduled", "class_in_progress"].includes(lesson.status)) },
    { title: "Completed", lessons: classes.filter(lesson => lesson.status === "class_completed") },
    { title: "Cancelled", lessons: classes.filter(lesson => lesson.status === "class_cancelled") },
    { title: "Other class records", lessons: classes.filter(lesson => !["class_scheduled", "class_rescheduled",
      "class_in_progress", "class_completed", "class_cancelled", "tutor_assignment_pending"].includes(lesson.status)) },
  ];
  return (
    <PageShell title="Classes" description="Upcoming appointments and class history." actions={<LearningLink event="dashboard_navigation_clicked" value={appRoutes.progress} href={appRoutes.progress} className="parent-link">Progress</LearningLink>}>
      <PaymentRecovery intents={intents} />
      {classes.length ? (<>
        {groups.filter(group => group.lessons.length).map(group => <section className="grid gap-3" key={group.title}>
        <h2 className="font-heading text-xl font-semibold">{group.title}</h2>
        {group.title === "Tutor matching" && <p className="text-sm text-text-muted">Tutorama is handling tutor assignment.</p>}
        <ClassRecords lessons={group.title === "Upcoming" ? group.lessons : [...group.lessons].reverse()} />
        </section>)}
        <NavigationLink className={`${primaryLink} w-fit`} href={appRoutes.scheduleClass}>Book Another Class</NavigationLink>
      </>) : (
        <Card className="grid gap-4">
          <LearningView event="classes_empty_state_viewed" />
          <h2 className="font-heading text-xl font-semibold">Your first class is the beginning</h2>
          <ol className="grid list-decimal gap-2 pl-5 text-sm text-text-muted">
            <li>Choose what to work on.</li>
            <li>Select a suitable time.</li>
            <li>Confirm the class.</li>
            <li>Prepare and begin.</li>
          </ol>
          <LearningLink href={appRoutes.scheduleClass} className={`${primaryLink} justify-self-start`}
            event="first_class_booking_started">Book the First Class</LearningLink>
        </Card>
      )}
    </PageShell>
  );
}
