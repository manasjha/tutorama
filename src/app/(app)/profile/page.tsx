import { NavigationLink } from "@/components/layout/NavigationProgress";
import { appRoutes } from "@/lib/constants/routes";
import { PageShell } from "@/components/layout/PageShell";
import { Card } from "@/components/ui/Card";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { requireCompletedOnboarding } from "@/features/auth/route-gates";
import { ProfileEditor } from "@/features/learning/ProfileEditor";
import { LearningView } from "@/features/learning/Tracking";

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { input, profile, user, catalogue } = await requireCompletedOnboarding();

  const fromBooking = (await searchParams).from === "booking";
  return (
    <PageShell title="Profile" description="Manage your account and your child’s learning details.">
      {fromBooking && <NavigationLink href={`${appRoutes.scheduleClass}?edit=1`} className="parent-link">Back to learning requirements</NavigationLink>}
      <LearningView event="student_profile_viewed" />
      <Card className="grid gap-3">
        <h2 className="font-heading text-xl font-semibold">Account information</h2>
        <div className="flex min-w-0 items-center gap-3">
          <UserAvatar avatarUrl={profile?.avatar_url} displayName={profile?.display_name} email={user.email} />
          <div className="min-w-0 break-words text-sm">
            <p className="font-semibold">{profile?.display_name}</p>
            <p>{user.email}</p>
          </div>
        </div>
      </Card>
      <ProfileEditor input={input} catalogue={catalogue} />
      <section className="grid gap-1 border-t border-border-soft pt-3">
        <h2 className="font-heading font-semibold">Class address</h2>
        <p className="text-sm text-text-muted">Review or update saved addresses at the address and timing step of a booking.</p>
        <NavigationLink href={appRoutes.scheduleClass} className="parent-link">Open booking</NavigationLink>
      </section>
    </PageShell>
  );
}
