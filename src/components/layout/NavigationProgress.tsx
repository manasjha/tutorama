"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition, type ComponentProps, type ReactNode } from "react";

const NavigationContext = createContext<{
  navigate: (href: string, replace?: boolean, scroll?: boolean) => void;
} | null>(null);

export function NavigationProgress({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const destination = useRef<string | null>(null);

  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => setSlow(true), 4000);
    return () => window.clearTimeout(timer);
  }, [pending]);

  const navigate = useCallback((href: string, replace = false, scroll?: boolean) => {
    if (pending && destination.current === href) return;
    destination.current = href;
    setSlow(false);
    startTransition(() => {
      if (replace) router.replace(href, { scroll });
      else router.push(href, { scroll });
    });
  }, [pending, router]);

  return (
    <NavigationContext.Provider value={{ navigate }}>
      <div className="pointer-events-none fixed inset-x-0 top-0 z-50" role="status">
        {pending && (
          <>
            <span className="sr-only">{slow ? "This is taking longer than usual." : "Loading page…"}</span>
            <span aria-hidden className="block h-1 overflow-hidden bg-trust-blue/15">
              <span className="block h-full w-1/3 bg-trust-blue motion-safe:animate-[route-progress_1.2s_ease-in-out_infinite_alternate]" />
            </span>
          </>
        )}
      </div>
      {pending && slow && <p className="fixed inset-x-0 top-1 z-50 bg-white p-2 text-center text-sm text-text-primary shadow">
        This is taking longer than usual. Your current page is still available.
      </p>}
      {children}
    </NavigationContext.Provider>
  );
}

export function useTaskNavigation() {
  return useContext(NavigationContext)?.navigate;
}

export function NavigationLink({ href, replace, scroll, ...props }: Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & { href: string }) {
  const navigation = useContext(NavigationContext);
  return (
    <Link {...props} href={href} replace={replace} scroll={scroll} onNavigate={(event) => {
      if (!navigation) return;
      const url = new URL(href, location.href);
      if (url.pathname === location.pathname && url.search === location.search) return;
      event.preventDefault();
      navigation.navigate(href, replace, scroll);
    }} />
  );
}
