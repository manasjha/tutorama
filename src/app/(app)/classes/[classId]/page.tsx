import { Icon } from "@/components/design-v2/primitives";
import { NavigationLink } from "@/components/layout/NavigationProgress";
import { classNextStep } from "@/features/classes/ClassRecords";
import { fulfilledClassIntent } from "@/features/checkout/service";
import { appRoutes } from "@/lib/constants/routes";
import { formatClassTime } from "@/lib/utils/class-time";
import { PageShell } from "@/components/layout/PageShell";
import { ErrorState } from "@/components/ui/ErrorState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { getClassForParent } from "@/features/classes/class-service";
import { analyticsEvents } from "@/lib/analytics/events";
import { trackEvent } from "@/lib/analytics/track";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type ClassDetailPageProps = {
  params: Promise<{ classId: string }>;
};

export default async function ClassDetailPage({ params }: ClassDetailPageProps) {
  const { classId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const classSession = user ? await getClassForParent(user.id, classId) : null;

  await trackEvent({
    eventName: analyticsEvents.classDetailViewed,
    pagePath: `/classes/${classId}`,
    userId: user?.id,
  });

  if (!classSession) {
    return (
      <PageShell title="Class not found">
        <ErrorState message="This class could not be found for your account." />
      </PageShell>
    );
  }

  const nextStep = classNextStep(classSession);
  const confirmation = user && classSession.status === "class_scheduled"
    ? await fulfilledClassIntent(user.id, classSession.id).catch(() => null) : null;
  return <PageShell title={`${classSession.subject_snapshot} class`}>
    <section className="parent-entry grid gap-3">
      <p className="parent-section-label flex items-center gap-2 text-sm font-bold"><Icon name="calendar" /> Home class · Class {classSession.grade_snapshot}</p>
      <h2 className="parent-entry-title">{formatClassTime(classSession.scheduled_start_at, classSession.scheduled_end_at) ?? "Time to be confirmed"}</h2>
      <div className="flex flex-wrap items-center gap-2"><StatusBadge status={classSession.status} /></div>
      <dl className="v2-appointment-details border-b border-border-soft pb-3">
        <div><dt><Icon name="book" /> Topic</dt><dd>{classSession.topic_text ?? "To be confirmed"}</dd></div>
        <div><dt><Icon name="person" /> Tutor</dt><dd>{classSession.tutor_id ? "Assigned" : "Assignment pending"}</dd></div>
        <div><dt><Icon name="clipboard" /> Payment</dt><dd><StatusBadge status={classSession.payment_status} /></dd></div>
      </dl>
      {nextStep && <p>{nextStep}</p>}
      <div className="flex flex-wrap gap-x-4">
        {confirmation?.captured_payment_id &&
          <NavigationLink href={`/classes/${classSession.id}/confirmation`} className="parent-link">Class preparation and receipt</NavigationLink>}
        <NavigationLink href={`/tuitions/${classSession.tuition_id}`} className="parent-link">View tuition</NavigationLink>
        <NavigationLink href={`${appRoutes.help}#contact`} className="parent-link">Get help with this class</NavigationLink>
        {(classSession.status === "class_completed" || classSession.status === "class_cancelled") &&
          <NavigationLink href={`${appRoutes.scheduleClass}?tuition=${classSession.tuition_id}`} className="parent-link">Book another class</NavigationLink>}
      </div>
    </section>
  </PageShell>;
}
