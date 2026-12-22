import { Icon } from "@/components/design-v2/primitives";
import { NavigationLink } from "@/components/layout/NavigationProgress";

import { PageShell } from "@/components/layout/PageShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { EmptyNotebook } from "@/components/ui/Illustrations";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { getTuitionsForParent } from "@/features/tuitions/tuition-service";
import { appRoutes } from "@/lib/constants/routes";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function TuitionsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const tuitions = user ? await getTuitionsForParent(user.id) : [];

  return (
    <PageShell
      title="Tuitions"
      description="Find the classes and tutoring arrangements for each subject."
    >
      {tuitions.length === 0 ? (
        <EmptyState
          illustration={<EmptyNotebook />}
          actionHref={appRoutes.scheduleClass}
          actionLabel="Schedule a Class"
          description="Book a class to start a tuition that groups classes by subject."
          title="No tuitions yet"
        />
      ) : (
        <ul className="parent-class-records">
          {tuitions.map(tuition => <li key={tuition.id} className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-3">
              <Icon name="book" />
              <div>
                <NavigationLink href={`/tuitions/${tuition.id}`} className="parent-link">{tuition.subject} tuition</NavigationLink>
                <p className="parent-meta">Class {tuition.grade_snapshot} · {tuition.service_area}</p>
              </div>
            </div>
            <StatusBadge status={tuition.status} />
          </li>)}
        </ul>
      )}
    </PageShell>
  );
}
