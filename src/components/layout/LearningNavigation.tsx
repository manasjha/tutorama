"use client";

import { usePathname } from "next/navigation";

import { LearningLink } from "@/features/learning/Tracking";
import { appRoutes } from "@/lib/constants/routes";
import { cn } from "@/lib/utils/cn";

const destinations = [
  { label: "Home", href: appRoutes.dashboard },
  { label: "Classes", href: appRoutes.classes },
  { label: "Book Class", href: appRoutes.scheduleClass },
  { label: "Progress", href: appRoutes.progress },
  { label: "Help", href: appRoutes.help },
];

export function LearningNavigation() {
  const path = usePathname();
  return (
    <nav aria-label="Main navigation" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 items-center gap-1 border-t border-border-soft bg-card px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-sm lg:sticky lg:top-6 lg:grid-cols-1 lg:rounded-2xl lg:border lg:p-3">
      {destinations.map(({ label, href }) => {
        const isBooking = href === appRoutes.scheduleClass;
        const current = path === href || (href === appRoutes.classes && path.startsWith("/classes/") && path !== appRoutes.scheduleClass);
        return (
          <LearningLink key={href} href={href} event="dashboard_navigation_clicked" value={href}
            aria-current={current ? "page" : undefined}
            className={cn("flex min-h-11 items-center justify-center rounded-lg px-1 text-center text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-trust-blue lg:justify-start lg:px-3 lg:text-sm",
              isBooking ? "bg-trust-blue text-white" : "text-text-muted hover:bg-background",
              current && (isBooking ? "underline underline-offset-4" : "bg-trust-blue/10 text-trust-blue underline underline-offset-4"))}>
            {label}
          </LearningLink>
        );
      })}
    </nav>
  );
}
