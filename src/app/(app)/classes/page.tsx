import { primaryLink } from "@/features/learning/styles";
import { NavigationLink } from "@/components/layout/NavigationProgress";

import { PageShell } from "@/components/layout/PageShell";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { requireCompletedOnboarding } from "@/features/auth/route-gates";
import { getClassesForParent } from "@/features/classes/class-service";
import { LearningLink, LearningView } from "@/features/learning/Tracking";
import { appRoutes } from "@/lib/constants/routes";

export default async function ClassesPage() {
  const { user, supabase } = await requireCompletedOnboarding();
  const classes = await getClassesForParent(user.id, supabase);
  return (
    <PageShell title="Classes">
      {classes.length ? (
        <ul className="grid gap-3">
          {classes.map((lesson) => (
            <li key={lesson.id}>
              <Card className="flex flex-wrap items-center justify-between gap-2">
                <NavigationLink className="font-semibold text-trust-blue underline" href={`/classes/${lesson.id}`}>{lesson.subject_snapshot} class</NavigationLink>
                <StatusBadge status={lesson.status} />
              </Card>
            </li>
          ))}
        </ul>
      ) : (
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
