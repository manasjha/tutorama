import { PageShell } from "@/components/layout/PageShell";
import { Card } from "@/components/ui/Card";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { requireCompletedOnboarding } from "@/features/auth/route-gates";
import { ProfileEditor } from "@/features/learning/ProfileEditor";
import { LearningView } from "@/features/learning/Tracking";

export default async function ProfilePage() {
  const { input, profile, user, catalogue } = await requireCompletedOnboarding();

  return (
    <PageShell title="My Profile">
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
    </PageShell>
  );
}
