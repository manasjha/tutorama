import { ResumeBooking } from "@/features/booking/ResumeBooking";
import { Icon } from "@/components/design-v2/primitives";
import { Suspense } from "react";

import { NavigationLink } from "@/components/layout/NavigationProgress";
import { PageShell } from "@/components/layout/PageShell";
import { ContentSkeleton } from "@/components/ui/ContentSkeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { requireCompletedOnboarding } from "@/features/auth/route-gates";
import { loadActiveBooking } from "@/features/booking/service";
import { PaymentRecovery } from "@/features/checkout/Recovery";
import { fulfilledClassIntent, parentIntents, requestTime } from "@/features/checkout/service";
import { ClassRecords } from "@/features/classes/ClassRecords";
import { getClassesForParent } from "@/features/classes/class-service";
import { debate } from "@/features/learning/options";
import { primaryLink } from "@/features/learning/styles";
import { getClassPricing } from "@/features/learning/service";
import { FocusOffer, LearningLink, LearningView, RetryPricing } from "@/features/learning/Tracking";
import { appRoutes } from "@/lib/constants/routes";
import { formatClassTime } from "@/lib/utils/class-time";

export default async function DashboardPage() {
  const { student, input, supabase, user } = await requireCompletedOnboarding();
  const classes = getClassesForParent(user.id, supabase);
  const booking = student ? loadActiveBooking(supabase, student.id) : Promise.resolve(null);
  const intents = parentIntents(user.id);

  return <PageShell title={`Hello, ${input.student_name}’s family.`} description={`Class ${input.grade} · ${input.board}`}>
    <ResumeBooking />
    <LearningView event="dashboard_viewed" />
    <Suspense fallback={<ContentSkeleton label="Checking your payment status…" />}>
      <HomePaymentRecovery intents={intents} />
    </Suspense>
    <Suspense fallback={<ContentSkeleton label="Loading your classes and booking…" />}>
      <HomeClasses classesPromise={classes} bookingPromise={booking} session={{ student, input, user, supabase }} />
    </Suspense>
  </PageShell>;
}

async function HomePaymentRecovery({ intents }: { intents: ReturnType<typeof parentIntents> }) {
  return <PaymentRecovery intents={await intents} />;
}

async function HomeClasses({ classesPromise, bookingPromise, session }: {
  classesPromise: ReturnType<typeof getClassesForParent>;
  bookingPromise: ReturnType<typeof loadActiveBooking>;
  session: Pick<Awaited<ReturnType<typeof requireCompletedOnboarding>>, "student" | "input" | "user" | "supabase">;
}) {
  const { student, input, user, supabase } = session;
  const [classes, booking] = await Promise.all([classesPromise, bookingPromise]);
  const upcoming = classes.find(lesson => ["class_scheduled", "class_rescheduled"].includes(lesson.status) &&
    lesson.scheduled_start_at && Date.parse(lesson.scheduled_start_at) > requestTime());
  const matching = classes.filter(lesson => lesson.status === "tutor_assignment_pending");
  const previous = classes.filter(lesson => ["class_completed", "class_cancelled"].includes(lesson.status)).reverse().slice(0, 3);
  const eligible = student?.first_class_offer_status !== "used" &&
    !classes.some(lesson => lesson.payment_status === "completed" || lesson.payment_status === "refunded");
  const firstVisit = !upcoming && previous.length === 0 && !matching.length && eligible;
  const pricingPromise = firstVisit ? getClassPricing(supabase) : null;
  return <>
    {upcoming && <section className="parent-entry parent-entry--upcoming grid gap-3">
      <p className="parent-section-label flex items-center gap-2 text-sm font-bold"><Icon name="calendar" /> Next home class</p>
      <h2 className="parent-entry-title">{formatClassTime(upcoming.scheduled_start_at, upcoming.scheduled_end_at)}</h2>
      <p><strong>{upcoming.subject_snapshot}</strong>{upcoming.topic_text && <> · {upcoming.topic_text}</>}</p>
      <div className="flex flex-wrap items-center gap-2 text-sm"><StatusBadge status={upcoming.status} />{upcoming.tutor_id ? <Suspense fallback={<span>Tutor assigned</span>}><HomeTutor userId={user.id} classId={upcoming.id} /></Suspense>
        : "Tutor assignment pending"}</div>
      <NavigationLink href={`/classes/${upcoming.id}`} className={`${primaryLink} w-fit`}>View class details</NavigationLink>
    </section>}
    <section id="first-class-offer" tabIndex={-1} aria-label={firstVisit ? "First-class offer" : "Booking"} className="grid gap-3">
      <FocusOffer />
      {booking ? <section className="parent-entry parent-entry--saved grid gap-2">
        <p className="parent-section-label flex items-center gap-2 text-sm font-bold"><Icon name="clipboard" /> Saved booking</p>
        <h2 className="parent-entry-title">Pick up where you left off.</h2>
        <p>{booking.draft.subject}{booking.snapshots.length > 0 && <> · {booking.snapshots.map(topic => topic.topic_name).join(" · ")}</>}</p>
        <NavigationLink href={appRoutes.scheduleClass} className={upcoming ? "parent-link w-fit" : `${primaryLink} w-fit`}>Continue booking</NavigationLink>
      </section> : firstVisit ? <Suspense fallback={<ContentSkeleton label="Loading first-class pricing…" />}>
        <FirstClassOffer pricingPromise={pricingPromise} />
      </Suspense> : <div className="flex flex-wrap gap-3">
        <NavigationLink href={previous[0] ? `${appRoutes.scheduleClass}?tuition=${previous[0].tuition_id}` : appRoutes.scheduleClass}
          className={upcoming ? "parent-link" : primaryLink}>{previous[0] ? `Book another ${previous[0].subject_snapshot} class` : "Book a class"}</NavigationLink>
      </div>}
    </section>
    {!!matching.length && <section className="grid gap-2">
      <h2 className="font-heading font-semibold">Tutor matching</h2>
      <p className="text-sm text-text-muted">Tutorama is handling the assignment. Open the class to see its current status.</p>
      <ClassRecords lessons={matching} />
    </section>}
    {input.subjects.length === 1 && input.subjects[0].subject === debate &&
      <p className="text-sm text-text-muted">Debate &amp; Communication Skills classes are coming soon. Maths, Science and SST are available to select.</p>}
    {!!previous.length && <section className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading font-semibold">Recent classes</h2>
        <NavigationLink href={appRoutes.classes} className="parent-link">View class history</NavigationLink>
      </div>
      <ClassRecords lessons={previous} />
    </section>}
  </>;
}

async function HomeTutor({ userId, classId }: { userId: string; classId: string }) {
  const intent = await fulfilledClassIntent(userId, classId).catch(() => null);
  return <span>{intent?.snapshot.tutor.name ? `Tutor: ${intent.snapshot.tutor.name}` : "Tutor assigned"}</span>;
}

async function FirstClassOffer({ pricingPromise }: { pricingPromise: ReturnType<typeof getClassPricing> | null }) {
  const pricing = await pricingPromise;
  return <div className="parent-entry parent-entry--worksheet grid gap-3">
    <p className="parent-meta parent-section-label">Your first home class</p>
    {pricing ? <>
      <LearningView event="first_class_banner_viewed" />
      <h2 className="parent-entry-title">{pricing.duration} minutes for {pricing.first}</h2>
      <p className="text-sm text-text-muted">For eligible students. Regular price {pricing.regular}.</p>
    </> : <>
      <h2 className="parent-entry-title">Start with a subject and topic.</h2>
      <p className="text-sm text-text-muted">First-class pricing is temporarily unavailable.</p>
      <RetryPricing />
    </>}
    <LearningLink href={appRoutes.scheduleClass} className={`${primaryLink} w-fit`}
      event="first_class_booking_started">Book the First Class</LearningLink>
  </div>;
}
