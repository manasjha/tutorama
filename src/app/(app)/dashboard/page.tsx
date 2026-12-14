import { PaymentRecovery } from "@/features/checkout/Recovery";
import { parentIntents, requestTime } from "@/features/checkout/service";
import { formatClassTime } from "@/lib/utils/class-time";
import { getClassesForParent } from "@/features/classes/class-service";
import { Suspense } from "react";

import { NavigationLink } from "@/components/layout/NavigationProgress";

import { PageShell } from "@/components/layout/PageShell";
import { ContentSkeleton } from "@/components/ui/ContentSkeleton";
import { Card } from "@/components/ui/Card";
import { requireCompletedOnboarding } from "@/features/auth/route-gates";
import { loadActiveBooking, loadEstimateConfig } from "@/features/booking/service";
import { debate } from "@/features/learning/options";
import { primaryLink } from "@/features/learning/styles";
import { getClassPricing } from "@/features/learning/service";
import { FocusOffer, LearningLink, LearningView, RetryPricing } from "@/features/learning/Tracking";
import { appRoutes } from "@/lib/constants/routes";

const gettingStarted = [
  "Tell us the learning requirement.",
  "Choose a suitable time.",
  "Review your suggested tutor.",
  "Confirm the class.",
];

export default async function DashboardPage() {
  const { student, input, supabase, user } = await requireCompletedOnboarding();
  const [classes, intents] = await Promise.all([getClassesForParent(user.id, supabase), parentIntents(user.id)]);
  const upcoming = classes.find(lesson => lesson.status === "class_scheduled" && lesson.scheduled_start_at &&
    Date.parse(lesson.scheduled_start_at) > requestTime());
  const eligible = student?.first_class_offer_status !== "used" &&
    !classes.some(lesson => lesson.payment_status === "completed" || lesson.payment_status === "refunded");
  const pricingPromise = eligible ? getClassPricing(supabase) : null;

  const bookingPromise = student ? loadActiveBooking(supabase, student.id) : null;

  return (
    <PageShell title={`${input.student_name}’s Tutorama`} description={`Class ${input.grade} · ${input.board}`}>
      <LearningView event="dashboard_viewed" />
      <PaymentRecovery intents={intents} />
      {upcoming && <Card className="grid gap-2">
        <h2 className="font-heading text-xl font-semibold">Upcoming class</h2>
        <p>{upcoming.subject_snapshot} · {formatClassTime(upcoming.scheduled_start_at, upcoming.scheduled_end_at)}</p>
        <NavigationLink href={`/classes/${upcoming.id}/confirmation`} className="font-semibold text-trust-blue underline">
          Prepare for class
        </NavigationLink>
      </Card>}
      <section id="first-class-offer" tabIndex={-1} aria-label="First-class offer">
        <FocusOffer />
        <Suspense fallback={<ContentSkeleton label="Checking for a saved booking…" />}>
          <ContinueBooking bookingPromise={bookingPromise} supabase={supabase} />
        </Suspense>
        <Suspense fallback={<ContentSkeleton label="Loading first-class pricing…" />}>
          <FirstClassOffer pricingPromise={pricingPromise} eligible={eligible} />
        </Suspense>
      </section>
      {input.subjects.length === 1 && input.subjects[0].subject === debate && (
        <p className="rounded-xl border border-border-soft bg-card p-4 text-sm text-text-muted">Debate &amp; Communication Skills classes are coming soon. You can also explore Maths, Science and SST as they become available for booking.</p>
      )}
      <Card>
        <h2 className="font-heading text-xl font-semibold">How to get started</h2>
        <ol className="mt-4 grid gap-2">
          {gettingStarted.map((step, index) => <li className="flex items-center gap-3 text-sm" key={step}>
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-trust-blue/10 font-semibold text-trust-blue" aria-hidden="true">{index + 1}</span>
            {step}
          </li>)}
        </ol>
      </Card>
    </PageShell>
  );
}

async function FirstClassOffer({ pricingPromise, eligible }: {
  pricingPromise: ReturnType<typeof getClassPricing> | null; eligible: boolean;
}) {
  const pricing = await pricingPromise;
  return (
    <Card className="grid gap-3 border-trust-blue/20 bg-trust-blue/5">
      {pricing && eligible ? (
        <>
          <LearningView event="first_class_banner_viewed" />
          <h2 id="offer-title" className="font-heading text-2xl font-semibold">First {pricing.duration}-minute home class for {pricing.first}</h2>
          <p className="text-sm text-text-muted">Regular price {pricing.regular}</p>
          <LearningLink href={appRoutes.scheduleClass} className={`${primaryLink} justify-self-start`}
            event="first_class_booking_started">Book the First Class</LearningLink>
        </>
      ) : eligible ? (
        <>
          <h2 id="offer-title" className="font-heading text-xl font-semibold">First-class pricing is temporarily unavailable</h2>
          <RetryPricing />
          <LearningLink href={appRoutes.scheduleClass} className={`${primaryLink} justify-self-start`}
            event="first_class_booking_started">Book the First Class</LearningLink>
        </>
      ) : (
        <>
          <h2 id="offer-title" className="font-heading text-xl font-semibold">Book a class</h2>
          <NavigationLink href={appRoutes.scheduleClass} className={`${primaryLink} justify-self-start`}>Book Another Class</NavigationLink>
        </>
      )}
    </Card>
  );
}

async function ContinueBooking({ bookingPromise, supabase }: {
  bookingPromise: ReturnType<typeof loadActiveBooking> | null;
  supabase: Parameters<typeof loadEstimateConfig>[0];
}) {
  const booking = await bookingPromise;
  if (!booking) return null;
  const config = await loadEstimateConfig(supabase).catch(() => null);
  const step = config?.version === booking.draft.config_version && booking.draft.current_step === "address_timing"
    ? "Address & Timing" : "Learning requirements";
  return (
    <Card className="mb-4 grid gap-2">
      <h2 className="font-heading text-xl font-semibold">Continue Booking</h2>
      <p className="text-sm">{booking.draft.subject}{booking.snapshots.length > 0 && <> · {booking.snapshots.map((topic) => topic.topic_name).join(" · ")}</>}</p>
      <p className="text-sm text-text-muted">Current step: {step}</p>
      <NavigationLink href={appRoutes.scheduleClass} className={`${primaryLink} justify-self-start`}>Continue Booking</NavigationLink>
    </Card>
  );
}
