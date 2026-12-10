import type { Viewport } from "next";
import { unstable_rethrow } from "next/navigation";
import type { ReactNode } from "react";

import { AppLayout } from "@/components/layout/AppLayout";
import { getLearningSession } from "@/features/auth/route-gates";

export const viewport: Viewport = { viewportFit: "cover" };
export const dynamic = "force-dynamic";

export default async function LoggedInLayout({ children }: { children: ReactNode }) {
  const session = await getLearningSession().catch((error: unknown) => {
    // The child guard shows a retry state. Help can still load without learning data.
    unstable_rethrow(error);
    return null;
  });
  return <AppLayout complete={session?.complete ?? false} studentName={session?.student?.student_name}>{children}</AppLayout>;
}
