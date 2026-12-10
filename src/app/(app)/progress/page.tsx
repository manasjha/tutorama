import { NavigationLink } from "@/components/layout/NavigationProgress";

import { PageShell } from "@/components/layout/PageShell";
import { Card } from "@/components/ui/Card";
import { requireCompletedOnboarding } from "@/features/auth/route-gates";
import { LearningView } from "@/features/learning/Tracking";
import { appRoutes } from "@/lib/constants/routes";

export default async function ProgressPage() {
  const { supabase, user } = await requireCompletedOnboarding();
  const { data, error } = await supabase.from("classes").select("id")
    .eq("parent_id", user.id).eq("status", "class_completed").limit(1);
  if (error) throw new Error("Could not load progress");
  return (
    <PageShell title="Progress">
      <Card className="grid gap-3">
        {!data.length && <LearningView event="progress_empty_state_viewed" />}
        <h2 className="font-heading text-xl font-semibold">{data.length ? "Learning progress" : "Progress will take shape after completed classes."}</h2>
        <p className="text-sm text-text-muted">Class reports, concepts covered, strengths, practice areas, homework and recommended next steps will appear here.</p>
        {!!data.length && <NavigationLink href={appRoutes.classes} className="justify-self-start text-sm font-semibold text-trust-blue underline">View classes</NavigationLink>}
      </Card>
    </PageShell>
  );
}
