import { notFound } from "next/navigation";
import { PageShell } from "@/components/layout/PageShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { getAuthenticatedParentSession } from "@/features/auth/route-gates";
import { formatClassTime } from "@/lib/utils/class-time";

export const dynamic = "force-dynamic";

export default async function AdminClassesPage() {
  const { profile, supabase } = await getAuthenticatedParentSession();
  if (profile?.role !== "admin") notFound();

  const { data: classes, error } = await supabase.from("classes")
    .select("id,subject_snapshot,grade_snapshot,scheduled_start_at,scheduled_end_at,status,payment_status")
    .order("scheduled_start_at", { ascending: false, nullsFirst: false }).limit(50);
  if (error) throw new Error("Could not load admin classes");
  return (
    <PageShell title="Classes">
      {classes?.length ? <ul className="grid gap-3">
        {classes.map(lesson => <li key={lesson.id}>
          <Card className="grid gap-2">
            <h2 className="font-heading text-lg font-semibold">{lesson.subject_snapshot} · Class {lesson.grade_snapshot}</h2>
            <p>{formatClassTime(lesson.scheduled_start_at, lesson.scheduled_end_at) ?? "Time to be confirmed"}</p>
            <div className="flex flex-wrap gap-2"><StatusBadge status={lesson.status} /><StatusBadge status={lesson.payment_status} /></div>
          </Card>
        </li>)}
      </ul> : <EmptyState title="No class records yet" description="Scheduled classes will appear here." />}
    </PageShell>
  );
}
