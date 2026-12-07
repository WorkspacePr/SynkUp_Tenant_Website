"use client";

import { useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";

import {
  getValidOnboardingAccessToken,
  readTenantLoginContext,
  redirectToTenantSignIn,
} from "@/lib/auth/tenant-session";
import {
  canAccessDashboardSection,
  getDashboardSection,
  getEffectiveDashboardRole,
  getAllowedDashboardPath,
  getRequestedDashboardRole,
} from "@/lib/auth/rbac";

function buildCurrentRoute(pathname: string, searchParams: URLSearchParams) {
  const query = searchParams.toString();
  return query ? `${pathname}?${query}` : pathname;
}

export function DashboardSessionGuard({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [hasVerifiedSession, setHasVerifiedSession] = useState(false);
  const lastVerificationAtRef = useRef(0);

  useEffect(() => {
    let isMounted = true;

    const verifySession = async (deduplicate = false) => {
      const now = Date.now();
      if (
        deduplicate &&
        now - lastVerificationAtRef.current < 1_000
      ) {
        return;
      }
      lastVerificationAtRef.current = now;

      const currentRoute = buildCurrentRoute(pathname, searchParams);
      const accessToken = await getValidOnboardingAccessToken({
        allowExpiredOnTransientFailure: hasVerifiedSession,
      });

      if (!accessToken) {
        redirectToTenantSignIn(currentRoute);
        return;
      }

      const authenticatedRole = getEffectiveDashboardRole(readTenantLoginContext());
      if (!authenticatedRole) {
        redirectToTenantSignIn(currentRoute);
        return;
      }

      const activeRole = getRequestedDashboardRole(
        authenticatedRole,
        searchParams.get("view"),
      );

      if (!canAccessDashboardSection(activeRole, getDashboardSection(pathname))) {
        const allowedPath = getAllowedDashboardPath(activeRole);
        window.location.replace(`${allowedPath}?view=${activeRole}`);
        return;
      }

      if (isMounted) {
        setHasVerifiedSession(true);
      }
    };

    // The initial check may show the guard. Once access has been established,
    // route, focus, and visibility checks run silently so the active workspace
    // stays mounted and retains its data, filters, and scroll position.
    void verifySession();

    const handleFocus = () => {
      void verifySession(true);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void verifySession(true);
      }
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      isMounted = false;
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [pathname, searchParams, hasVerifiedSession]);

  // Check access synchronously when navigating. The asynchronous token refresh
  // remains silent after the first verified page, so route changes do not
  // unmount the dashboard and discard its in-memory state.
  const context = hasVerifiedSession ? readTenantLoginContext() : null;
  const authenticatedRole = getEffectiveDashboardRole(context);
  const activeRole = authenticatedRole
    ? getRequestedDashboardRole(authenticatedRole, searchParams.get("view"))
    : null;
  const allowedRoute = activeRole && canAccessDashboardSection(activeRole, getDashboardSection(pathname));

  if (!hasVerifiedSession || !allowedRoute) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background px-6 text-center text-muted-foreground" role="status" aria-live="polite">
        <LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
        <p className="text-sm">Verifying your session...</p>
      </div>
    );
  }

  return <>{children}</>;
}
