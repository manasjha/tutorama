"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Icon } from "@/components/design-v2/primitives";
import { NavigationLink } from "@/components/layout/NavigationProgress";
import { LearningLink } from "@/features/learning/Tracking";
import { appRoutes } from "@/lib/constants/routes";

const destinations = [
  { label: "Home", href: appRoutes.dashboard, icon: "home" },
  { label: "Classes", href: appRoutes.classes, icon: "calendar" },
  { label: "Tuitions", href: appRoutes.tuitions, icon: "book" },
  { label: "Profile", href: appRoutes.profile, icon: "person" },
] as const;

export function LearningNavigation() {
  const path = usePathname();

  return <nav aria-label="Main navigation" className="parent-nav">
    {destinations.map(({ label, href, icon }) => (
      <LearningLink key={href} href={href} event="dashboard_navigation_clicked" value={href}
        aria-current={path === href || path.startsWith(href + "/") ? "page" : undefined}>
        <Icon name={icon} />{label}
      </LearningLink>
    ))}
  </nav>;
}

export function ParentMasthead({ children }: { children: ReactNode }) {
  return isTaskPath(usePathname()) ? null : children;
}

function isTaskPath(path: string) {
  return path === appRoutes.onboarding || path.startsWith(appRoutes.scheduleClass) || path.startsWith("/classes/review/");
}

export function ParentWorkspace({ children, complete, navigation }: {
  children: ReactNode; complete: boolean; navigation: ReactNode;
}) {
  const path = usePathname();
  const flow = isTaskPath(path);
  const tabs = complete && !flow;
  const back = flow ? null
    : path.startsWith("/classes/") ? { href: appRoutes.classes, label: "Classes" }
    : path.startsWith("/tuitions/") ? { href: appRoutes.tuitions, label: "Tuitions" }
    : path === appRoutes.progress ? { href: appRoutes.dashboard, label: "Home" }
    : null;
  return <div className="parent-width parent-workspace" data-tabs={tabs} data-setup={!complete} data-task={flow}>
    {tabs && navigation}
    <main id="main" tabIndex={-1} className="parent-main">
      {back && <NavigationLink href={back.href} className="parent-link parent-back">
        <Icon name="back" />{back.label}
      </NavigationLink>}
      {children}
    </main>
  </div>;
}
