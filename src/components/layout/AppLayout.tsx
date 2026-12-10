import { NavigationLink } from "@/components/layout/NavigationProgress";
import type { ReactNode } from "react";

import { SubmitButton } from "@/components/ui/SubmitButton";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { logout } from "@/features/auth/auth-actions";
import { appRoutes } from "@/lib/constants/routes";
import { cn } from "@/lib/utils/cn";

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
            <details className="relative min-w-0">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-1 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-trust-blue">
                <UserAvatar displayName={studentName} />
                <span className="max-w-28 truncate sm:max-w-52">{studentName}</span>
                <span className="sr-only">Account menu</span>
                <span aria-hidden="true">▾</span>
              </summary>
              <div className="absolute right-0 z-40 mt-1 grid min-w-36 rounded-xl border border-border-soft bg-card p-2 shadow-sm">
                <NavigationLink className="flex min-h-11 items-center rounded-lg px-3 text-sm hover:bg-background" href={appRoutes.profile}>My Profile</NavigationLink>
                <form action={logout}><SubmitButton variant="ghost" className="w-full justify-start px-3" loadingText="Signing out…">Log Out</SubmitButton></form>
              </div>
            </details>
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
