"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { logout } from "@/features/auth/auth-actions";
import { appRoutes } from "@/lib/constants/routes";
import { NavigationLink } from "./NavigationProgress";

export function AccountMenu({ studentName }: { studentName?: string | null }) {
  const path = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);

  useEffect(() => {
    const details = menu.current;
    if (!details) return;
    details.open = false;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !details?.contains(event.target) && details) details.open = false;
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && details?.open) {
        event.preventDefault();
        trigger.current?.focus();
        details.open = false;
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [path]);

  return (
    <details ref={menu} className="relative min-w-0">
      <summary ref={trigger} className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-1 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-trust-blue">
        <UserAvatar displayName={studentName} />
        <span className="max-w-28 truncate sm:max-w-52">{studentName}</span>
        <span className="sr-only">Account menu</span>
        <span aria-hidden="true">▾</span>
      </summary>
      <div className="absolute right-0 z-40 mt-1 grid min-w-36 border border-border-soft bg-card p-2 shadow-sm">
        <NavigationLink className="flex min-h-11 items-center rounded-lg px-3 text-sm hover:bg-background" href={appRoutes.profile}
          onClick={() => { if (menu.current) menu.current.open = false; }}>My Profile</NavigationLink>
        <form action={logout}><SubmitButton variant="ghost" className="w-full justify-start px-3" loadingText="Signing out…">Log Out</SubmitButton></form>
      </div>
    </details>
  );
}
