import { redirectCompletedOnboarding, getLearningSession } from "@/features/auth/route-gates";
import { LearningForm } from "@/features/learning/LearningForm";

export default async function OnboardingPage() {
  await redirectCompletedOnboarding();
  const { input, step, student, catalogue, correction } = await getLearningSession();

  return <LearningForm initial={input} catalogue={catalogue} correction={correction} resumeStep={step} resumed={!!student} />;
}
