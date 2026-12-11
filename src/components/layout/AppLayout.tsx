import { NavigationLink } from "@/components/layout/NavigationProgress";
import type { ReactNode } from "react";

import { SubmitButton } from "@/components/ui/SubmitButton";
import { logout } from "@/features/auth/auth-actions";
import { appRoutes } from "@/lib/constants/routes";
import { cn } from "@/lib/utils/cn";

import { AccountMenu } from "./AccountMenu";
import { LearningNavigation } from "./LearningNavigation";

export function AppLayout({ children, studentName, complete }: {
  children: ReactNode; studentName?: string | null; complete: boolean;
}) {
  return (
    <div className="min-h-screen bg-background text-text-primary">
      <header className="border-b border-border-soft bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <NavigationLink href={complete ? appRoutes.dashboard : appRoutes.onboarding} className="font-heading text-xl font-semibold text-trust-blue">Tutorama</NavigationLink>
          {complete ? (
            <AccountMenu studentName={studentName} />
          ) : (
            <div className="flex items-center gap-2 text-sm font-semibold">
              <NavigationLink href={appRoutes.help} className="flex min-h-11 items-center px-2 text-trust-blue">Help</NavigationLink>
              <form action={logout}><SubmitButton variant="ghost" className="px-2" loadingText="Signing out…">Log Out</SubmitButton></form>
            </div>
          )}
        </div>
      </header>
      <div className={cn("mx-auto grid w-full gap-6 px-4 pt-6 sm:px-6 lg:py-8",
        complete ? "max-w-6xl pb-[calc(5rem+env(safe-area-inset-bottom))] lg:grid-cols-[172px_minmax(0,1fr)]" : "max-w-2xl pb-8")}>
        {complete && <aside><LearningNavigation /></aside>}
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
