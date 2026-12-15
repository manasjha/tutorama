import { PageShell } from "@/components/layout/PageShell";
import { NavigationLink } from "@/components/layout/NavigationProgress";
import { ClassRecords } from "@/features/classes/ClassRecords";
import { getClassesForParent } from "@/features/classes/class-service";
import { primaryLink } from "@/features/learning/styles";
import { appRoutes } from "@/lib/constants/routes";
import { ErrorState } from "@/components/ui/ErrorState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { getTuitionForParent } from "@/features/tuitions/tuition-service";
import { analyticsEvents } from "@/lib/analytics/events";
import { trackEvent } from "@/lib/analytics/track";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type TuitionDetailPageProps = {
  params: Promise<{ tuitionId: string }>;
};

export default async function TuitionDetailPage({
  params,
}: TuitionDetailPageProps) {
  const { tuitionId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const tuition = user ? await getTuitionForParent(user.id, tuitionId) : null;

  await trackEvent({
    eventName: analyticsEvents.tuitionDetailViewed,
    pagePath: `/tuitions/${tuitionId}`,
    userId: user?.id,
  });

  if (!tuition) {
    return (
      <PageShell title="Tuition not found">
        <ErrorState message="This tuition could not be found for your account." />
      </PageShell>
    );
  }

  const classes = user ? (await getClassesForParent(user.id, supabase)).filter(lesson => lesson.tuition_id === tuitionId) : [];
  return <PageShell title={`${tuition.subject} tuition`} description={`Class ${tuition.grade_snapshot} · ${tuition.service_area}`}>
    <section className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge status={tuition.status} />
        <NavigationLink className={primaryLink} href={`${appRoutes.scheduleClass}?tuition=${tuitionId}`}>Book another class</NavigationLink>
      </div>
      <h2 className="font-heading font-semibold">Class records</h2>
      {classes.length ? <ClassRecords lessons={classes} /> : <p className="text-sm text-text-muted">There are no class records for this tuition yet.</p>}
      <NavigationLink className="parent-link" href={`${appRoutes.help}#contact`}>Get help with this tuition</NavigationLink>
    </section>
  </PageShell>;
}
