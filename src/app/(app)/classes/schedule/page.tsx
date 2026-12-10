import { primaryLink } from "@/features/learning/styles";
import Link from "next/link";

import { PageShell } from "@/components/layout/PageShell";
import { Card } from "@/components/ui/Card";
import { LearningView } from "@/features/learning/Tracking";
import { appRoutes } from "@/lib/constants/routes";

export default function ScheduleClassPage() {
  return (
    <PageShell title="Book Class">
      <LearningView event="booking_unavailable_viewed" />
      <Card className="grid gap-4">
        <h2 className="font-heading text-xl font-semibold">Class booking will be available soon</h2>
        <p className="text-sm text-text-muted">In the meantime, you can contact Tutorama for help with your learning requirements.</p>
        <div className="flex flex-wrap items-center gap-3">
          <Link href={`${appRoutes.help}#contact`} className={primaryLink}>Contact Tutorama</Link>
          <Link href={appRoutes.dashboard} className="flex min-h-11 items-center px-2 text-sm font-semibold text-trust-blue">Back to Home</Link>
        </div>
      </Card>
    </PageShell>
  );
}
