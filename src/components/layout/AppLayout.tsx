import type { ReactNode } from "react";

import { DesignFrame } from "@/components/design-v2/frame";
import { LandingWordmark } from "@/components/landing/LandingWordmark";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { logout } from "@/features/auth/auth-actions";
import { LearningLink } from "@/features/learning/Tracking";
import { appRoutes } from "@/lib/constants/routes";
import { AccountMenu } from "./AccountMenu";
import { LearningNavigation, ParentMasthead, ParentWorkspace } from "./LearningNavigation";
import "./parent.css";

export function AppLayout({ children, studentName, complete }: {
  children: ReactNode; studentName?: string | null; complete: boolean;
}) {
  return (
    <DesignFrame className="parent-app">
      <ParentMasthead><header className="parent-masthead">
        <div className="parent-width parent-masthead-inner">
          <div className="parent-brand">
            <LandingWordmark href={complete ? appRoutes.dashboard : appRoutes.onboarding} />
            <span className="parent-meta" aria-hidden="true">Parent account</span>
          </div>
          <div className="parent-account">
            <LearningLink href={appRoutes.help} event="dashboard_navigation_clicked" value={appRoutes.help} className="parent-link">Help</LearningLink>
            {complete ? <AccountMenu studentName={studentName} /> :
              <form action={logout}><SubmitButton variant="ghost" className="px-2" loadingText="Signing out…">Log out</SubmitButton></form>}
          </div>
        </div>
      </header></ParentMasthead>
      <ParentWorkspace complete={complete} navigation={<LearningNavigation />}>
        {children}
      </ParentWorkspace>
    </DesignFrame>
  );
}
