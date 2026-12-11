import { PageShell } from "@/components/layout/PageShell";
import { redirectCompletedOnboarding, getLearningSession } from "@/features/auth/route-gates";
import { LearningForm } from "@/features/learning/LearningForm";

export default async function OnboardingPage() {
  await redirectCompletedOnboarding();
  const { input, step, student, catalogue, correction } = await getLearningSession();

  return (
    <PageShell title="Let’s set up your Tutorama experience"
      description="Tell us about the student and what kind of learning support would be most useful.">
      <LearningForm initial={input} catalogue={catalogue} correction={correction} resumeStep={step} resumed={!!student} />
    </PageShell>
  );
}
