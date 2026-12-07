"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { buildTenantSignInUrl, logoutTenantSession, readTenantLoginContext, storeTenantLoginContext } from "@/lib/auth/tenant-session";
import type { TenantLoginContext } from "@/lib/auth/tenant-session";
import { canAccessNavigationItem, getAccessibleDashboardRoles, getEffectiveDashboardRole, getRequestedDashboardRole } from "@/lib/auth/rbac";
import { getTenantUnits } from "@/features/dashboard/api/tenant-units";
import { getTenantAudiences } from "@/features/dashboard/api/tenant-audiences";
import { getUnitAdminDashboard } from "@/features/dashboard/api/unit-admin-dashboard";
import { getAudienceAdminDashboard } from "@/features/dashboard/api/audience-admin-dashboard";
import { getTenantSettings } from "@/features/dashboard/api/tenant-settings";
import type { TenantSearchResult } from "@/features/dashboard/api/tenant-search";
import { resolveUnitScope } from "./unit-scope.mjs";
import { cn } from "@/utils";

import {
  ActionQueueCard,
  AudienceLivePanelMatch,
  AudienceMetrics,
  DisputeSlaCard,
  PerformanceCard,
  ProvisioningVisibilityCard,
  QuickActionsCard,
  RoleMetrics,
  SessionCard,
  SessionIntegrityCard,
  SavedViewsCard,
  SimpleListCard,
  SystemHealthCard,
  TrendCard,
  ReportCard,
  roleConfigs,
} from "../showcase";
import { AudienceAdminDashboard } from "../audience-admin/AudienceAdminDashboard";
import { SuperAdminDashboard } from "../super-admin/SuperAdminDashboard";
import { UnitAdminDashboard } from "../unit-admin/UnitAdminDashboard";
import { ShowcaseNavbar } from "../showcase/shell/ShowcaseNavbar";
import { ShowcaseSidebar } from "../showcase/shell/ShowcaseSidebar";
import type { RoleKey, SelectOption } from "../showcase";
import { UnitsWorkspace } from "../showcase/units/UnitsWorkspace";
import { AudienceWorkspace } from "../showcase/audience/AudienceWorkspace";
import { UsersWorkspace } from "../showcase/users/UsersWorkspace";
import { AttendanceWorkspace } from "../showcase/attendance/AttendanceWorkspace";
import { ReportsWorkspace } from "../showcase/reports/ReportsWorkspace";
import { SubscriptionWorkspace } from "../showcase/subscription/SubscriptionWorkspace";
import { SettingsWorkspace } from "../showcase/settings/SettingsWorkspace";
import { SessionsWorkspace } from "../showcase/sessions/SessionsWorkspace";
import { InheritedDashboardEmptyState } from "./InheritedDashboardEmptyState";
import { DashboardScopeState } from "./DashboardScopeState";

type SectionKey = "dashboard" | "units" | "sessions" | "audience" | "users" | "attendance" | "reports" | "subscription" | "settings";
type UnitWorkspaceView = "overview" | "list";
type ThemePreference = "light" | "dark";

const THEME_PREFERENCE_STORAGE_KEY = "synkup-theme-preference";
const ACTIVE_SCOPE_STORAGE_PREFIX = "synkup-active-dashboard-scope";
const EMPTY_SCOPE_IDS: number[] = [];
const profileNameLookups = new Map<string, Promise<{ firstName: string; profileName: string } | null>>();

function getProfileNameOnce(userId: number, organizationId?: number) {
  const key = `${organizationId ?? "unknown"}:${userId}`;
  let pending = profileNameLookups.get(key);
  if (!pending) {
    pending = getTenantSettings().then((result) => {
      if (!result.success || result.data.current_user.user_id !== userId) return null;
      const user = result.data.current_user;
      return {
        firstName: user.first_name?.trim() || "",
        profileName: user.full_name?.trim() || [user.first_name, user.last_name].filter(Boolean).join(" ").trim() || user.email,
      };
    }).catch(() => null);
    profileNameLookups.set(key, pending);
  }
  return pending;
}
const SCOPE_AVAILABILITY_CACHE_TTL_MS = 5 * 60 * 1000;
const EMPTY_SCOPE_AVAILABILITY_CACHE_TTL_MS = 10 * 1000;

type ScopeAvailability = {
  loading: boolean;
  units: { id: number; name: string }[];
  audiences: { id: number; name: string; unitId: number }[];
  unitsError: boolean;
  unitsStatus?: number;
  audiencesError: boolean;
};

const scopeAvailabilityCache = new Map<
  string,
  { value: Omit<ScopeAvailability, "loading">; expiresAt: number }
>();
const scopeAvailabilityRequests = new Map<
  string,
  Promise<Omit<ScopeAvailability, "loading">>
>();

function getCachedScopeAvailability(key: string) {
  const cached = scopeAvailabilityCache.get(key);
  if (!cached || cached.expiresAt <= Date.now()) {
    scopeAvailabilityCache.delete(key);
    return null;
  }

  return cached.value;
}

async function loadScopeAvailability(organizationId: number, authenticatedRole: RoleKey, userId?: number, force = false) {
  const key = `${organizationId}:${authenticatedRole}:${userId ?? "unknown"}`;
  if (!force) {
    const cached = getCachedScopeAvailability(key);
    if (cached) return cached;

    const pending = scopeAvailabilityRequests.get(key);
    if (pending) return pending;
  }

  const request = Promise.all([
    authenticatedRole === "unit" ? getUnitAdminDashboard() : Promise.resolve(null),
    authenticatedRole === "super" ? getTenantUnits({ page: 1 }) : Promise.resolve(null),
    authenticatedRole === "audience" ? getAudienceAdminDashboard() : Promise.resolve(null),
    authenticatedRole === "audience" ? Promise.resolve(null) : getTenantAudiences({ page: 1, page_size: 250 }),
  ]).then(([unitDashboardResult, superUnitsResult, audienceDashboardResult, audiencesResult]) => {
    const units = authenticatedRole === "unit"
      ? unitDashboardResult?.success ? unitDashboardResult.data.scope.accessible_units : []
      : superUnitsResult?.success ? superUnitsResult.data.data.map((unit) => ({ id: unit.unit_id, name: unit.name })) : [];
    const value: Omit<ScopeAvailability, "loading"> = {
      units,
      audiences: authenticatedRole === "audience"
        ? audienceDashboardResult?.success ? audienceDashboardResult.data.scope.accessible_audiences.map((audience) => ({
            id: audience.id, name: audience.name, unitId: audience.unit_id,
          })) : []
        : audiencesResult?.success
        ? audiencesResult.data.results.map((audience) => ({
            id: audience.audience_id,
            name: audience.name,
            unitId: audience.unit,
          }))
        : [],
      unitsError: authenticatedRole === "unit" ? !unitDashboardResult?.success : authenticatedRole === "super" ? !superUnitsResult?.success : false,
      unitsStatus: unitDashboardResult && !unitDashboardResult.success ? unitDashboardResult.status : undefined,
      audiencesError: authenticatedRole === "audience" ? !audienceDashboardResult?.success : !audiencesResult?.success,
    };

    if (!value.unitsError && !value.audiencesError) scopeAvailabilityCache.set(key, {
      value,
      expiresAt:
        Date.now() +
        (value.units.length === 0 || value.audiences.length === 0
          ? EMPTY_SCOPE_AVAILABILITY_CACHE_TTL_MS
          : SCOPE_AVAILABILITY_CACHE_TTL_MS),
    });
    scopeAvailabilityRequests.delete(key);
    return value;
  }).catch(() => {
    const value: Omit<ScopeAvailability, "loading"> = {
      units: [],
      audiences: [],
      unitsError: true,
      unitsStatus: 0,
      audiencesError: true,
    };
    scopeAvailabilityRequests.delete(key);
    return value;
  });

  scopeAvailabilityRequests.set(key, request);
  return request;
}

function getDashboardUserName(context: TenantLoginContext | null) {
  return context?.firstName?.trim() || "Admin";
}

type TenantDashboardShellProps = {
  initialSection?: SectionKey;
  initialUnitWorkspaceView?: UnitWorkspaceView;
};

export function TenantDashboardShell({
  initialSection = "dashboard",
  initialUnitWorkspaceView = "overview",
}: TenantDashboardShellProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [loginContext, setLoginContext] = useState<TenantLoginContext | null>(null);
  const authenticatedRole = getEffectiveDashboardRole(loginContext);
  const [role, setRole] = useState<RoleKey>("audience");
  const [themePreference, setThemePreference] = useState<ThemePreference>("light");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [subscriptionDenial, setSubscriptionDenial] = useState<string | null>(null);
  useEffect(() => {
    const onDenial = (event: Event) => setSubscriptionDenial((event as CustomEvent<{ code: string }>).detail.code);
    window.addEventListener("synkup:subscription-denied", onDenial);
    return () => window.removeEventListener("synkup:subscription-denied", onDenial);
  }, []);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {
      "super-Audiences": false,
      "super-Users": true,
      "super-Attendance": false,
      "super-System Status": false,
      "unit-Users": true,
      "audience-Activity Feed": true,
    },
  );
  const [selectedScope, setSelectedScope] = useState("");
  const [audienceUnitId, setAudienceUnitId] = useState<number | null>(null);
  const [availability, setAvailability] = useState<ScopeAvailability>({
    loading: true,
    units: [] as { id: number; name: string }[],
    audiences: [] as { id: number; name: string; unitId: number }[],
    unitsError: false,
    audiencesError: false,
  });
  const [availabilityRequest, setAvailabilityRequest] = useState(0);
  useEffect(() => {
    if (!loginContext?.userId || loginContext.profileName?.trim()) return;
    let active = true;
    void getProfileNameOnce(loginContext.userId, loginContext.organizationId).then((profile) => {
      if (!profile) return;
      if (readTenantLoginContext()?.userId !== loginContext.userId) return;
      storeTenantLoginContext(profile);
      if (active) setLoginContext((current) => current?.userId === loginContext.userId ? { ...current, ...profile } : current);
    });
    return () => { active = false; };
  }, [loginContext?.userId, loginContext?.organizationId, loginContext?.profileName]);
  const requestedView = searchParams.get("view");
  const requestedUnitId = searchParams.get("unitId");

  useEffect(() => {
    const context = readTenantLoginContext();
    setLoginContext(context);
    const authenticatedDashboardRole = getEffectiveDashboardRole(context);
    if (!authenticatedDashboardRole) return;

    const nextRole = getRequestedDashboardRole(
      authenticatedDashboardRole,
      requestedView,
    );

    setRole(nextRole);
    if (authenticatedDashboardRole === "unit" && nextRole === "audience") {
      const storedUnit = window.sessionStorage.getItem(`${ACTIVE_SCOPE_STORAGE_PREFIX}:${context?.organizationId ?? "unknown"}:unit`);
      setAudienceUnitId(Number(/^unit:(\d+)$/.exec(storedUnit ?? "")?.[1]) || null);
    }
    setSelectedScope(
      nextRole === "super"
        ? context?.organizationName || "Organisation"
        : "Loading scope...",
    );
  }, [requestedView]);

  useEffect(() => {
    const storedTheme = window.localStorage.getItem(THEME_PREFERENCE_STORAGE_KEY);
    const nextTheme: ThemePreference = storedTheme === "dark" ? "dark" : "light";

    setThemePreference(nextTheme);
    document.documentElement.classList.toggle("dark", nextTheme === "dark");
  }, []);

  useEffect(() => {
    let active = true;
    const organizationId = loginContext?.organizationId;
    const effectiveRole = getEffectiveDashboardRole(loginContext);

    if (!organizationId) {
      setAvailability({
        loading: false,
        units: [],
        audiences: [],
        unitsError: false,
        audiencesError: false,
      });
      return () => { active = false; };
    }

    const cached = availabilityRequest === 0 && effectiveRole
      ? getCachedScopeAvailability(`${organizationId}:${effectiveRole}:${loginContext?.userId ?? "unknown"}`)
      : null;

    if (cached) {
      setAvailability({ loading: false, ...cached });
      return () => { active = false; };
    }

    setAvailability((current) => ({ ...current, loading: true }));
    if (!effectiveRole) return () => { active = false; };
    void loadScopeAvailability(organizationId, effectiveRole, loginContext?.userId, availabilityRequest > 0).then((result) => {
      if (!active) return;
      setAvailability({
        loading: false,
        ...result,
      });
      if (effectiveRole === "unit" && !result.unitsError) {
        const unitScope = result.units.map((unit) => unit.id);
        const oldScope = loginContext?.unitScope ?? [];
        if (unitScope.length !== oldScope.length || unitScope.some((id, index) => id !== oldScope[index])) {
          storeTenantLoginContext({ unitScope });
          setLoginContext((current) => current ? { ...current, unitScope } : current);
        }
      }
      if (getEffectiveDashboardRole(loginContext) === "audience") {
        const audienceScope = result.audiences.map((audience) => audience.id);
        const storedAudienceScope = loginContext?.audienceScope ?? [];
        const scopeChanged = audienceScope.length !== storedAudienceScope.length ||
          audienceScope.some((id, index) => id !== storedAudienceScope[index]);
        if (scopeChanged) {
          storeTenantLoginContext({ audienceScope });
          setLoginContext((current) => current ? { ...current, audienceScope } : current);
        }
      }
    });

    return () => { active = false; };
  }, [availabilityRequest, initialSection, loginContext]);

  useEffect(() => {
    if (availability.loading) return;

    if (role === "unit" && authenticatedRole === "unit" && !availability.unitsError) {
      const storageKey = `${ACTIVE_SCOPE_STORAGE_PREFIX}:${loginContext?.organizationId ?? "unknown"}:${role}`;
      const selected = resolveUnitScope(availability.units, requestedUnitId, selectedScope.startsWith("unit:") ? selectedScope : window.sessionStorage.getItem(storageKey));
      if (selected && selected.value !== selectedScope) setSelectedScope(selected.value);
      if (selected) window.sessionStorage.setItem(storageKey, selected.value);
      if (!selected && selectedScope !== "") setSelectedScope("");
      if (requestedUnitId && !availability.units.some((unit) => String(unit.id) === requestedUnitId)) {
        const next = new URLSearchParams(searchParams.toString());
        next.delete("unitId");
        router.replace(`${window.location.pathname}${next.size ? `?${next}` : ""}`);
      }
      return;
    }
    const options = role === "super"
      ? [loginContext?.organizationName || "Organisation"]
      : role === "unit"
        ? availability.units
            .filter((unit) => authenticatedRole === "super" || authenticatedRole === "unit")
            .map((unit) => `Unit: ${unit.name}`)
        : availability.audiences
            .filter((audience) =>
              authenticatedRole === "super" ||
              (authenticatedRole === "unit" && availability.units.some((unit) => unit.id === audience.unitId) && (audienceUnitId === null || audience.unitId === audienceUnitId)) ||
              authenticatedRole === "audience",
            )
            .map((audience) => `Audience: ${audience.name}`);

    if (options.length > 0 && !options.includes(selectedScope)) {
      const storageKey = `${ACTIVE_SCOPE_STORAGE_PREFIX}:${loginContext?.organizationId ?? "unknown"}:${role}`;
      const storedScope = window.sessionStorage.getItem(storageKey);
      setSelectedScope(storedScope && options.includes(storedScope) ? storedScope : options[0]);
    }
  }, [authenticatedRole, availability, loginContext, role, selectedScope, requestedUnitId, router, searchParams, audienceUnitId]);

  const config = roleConfigs[role];
  const dashboardUserName = getDashboardUserName(loginContext);
  const activeSection = initialSection;
  const unitWorkspaceView = initialUnitWorkspaceView;
  const selectedUnitId = Number(requestedUnitId) || undefined;
  const dashboardViewQuery = `?view=${role}`;
  const navMain = useMemo(
    () =>
      config.navMain.filter((item) => canAccessNavigationItem(role, item.label)).map((item) => ({
        ...item,
        href:
          item.label === "Dashboard"
            ? `/dashboard${dashboardViewQuery}`
            : item.label === "Units"
              ? `/dashboard/units${dashboardViewQuery}`
            : item.label === "Audience" || item.label === "Audiences"
              ? `/dashboard/audience${dashboardViewQuery}`
            : item.label === "Users"
                ? `/dashboard/users${dashboardViewQuery}`
            : item.label === "Sessions"
                ? `/dashboard/sessions${dashboardViewQuery}`
            : item.label === "Attendance"
                ? `/dashboard/attendance${dashboardViewQuery}`
                : item.label === "Reports"
                  ? `/dashboard/reports${dashboardViewQuery}`
                : item.label === "Subscription"
                  ? `/dashboard/subscription${dashboardViewQuery}`
                  : item.label === "Settings"
                    ? `/dashboard/settings${dashboardViewQuery}`
                  : item.href,
        active:
          activeSection === "units"
            ? item.label === "Units"
            : activeSection === "audience"
              ? item.label === "Audience" || item.label === "Audiences"
            : activeSection === "users"
              ? item.label === "Users"
            : activeSection === "sessions"
              ? item.label === "Sessions"
            : activeSection === "attendance"
              ? item.label === "Attendance"
              : activeSection === "reports"
                ? item.label === "Reports"
                : activeSection === "subscription"
                  ? item.label === "Subscription"
                  : activeSection === "settings"
                    ? item.label === "Settings"
              : item.label === "Dashboard",
      })),
    [activeSection, config.navMain, dashboardViewQuery, role],
  );
  const navBottom = useMemo(
    () =>
      config.navBottom.map((item) => ({
        ...item,
        href: item.label === "Settings" ? `/dashboard/settings${dashboardViewQuery}` : item.href,
        active: item.label === "Settings" && activeSection === "settings",
      })),
    [activeSection, config.navBottom, dashboardViewQuery],
  );
  const darkMode = themePreference === "dark";

  function handleThemeChange(nextTheme: ThemePreference) {
    setThemePreference(nextTheme);
    window.localStorage.setItem(THEME_PREFERENCE_STORAGE_KEY, nextTheme);
    document.documentElement.classList.toggle("dark", nextTheme === "dark");
  }

  async function handleLogout() {
    if (isLoggingOut) {
      return;
    }

    setIsLoggingOut(true);
    await logoutTenantSession();
    window.location.replace(buildTenantSignInUrl());
  }

  const chartHeights = useMemo(
    () =>
      role === "unit"
        ? [34, 58, 42, 71, 65, 35, 43]
        : role === "audience"
          ? [54, 66, 58, 71, 64, 68, 62]
          : [41, 48, 43, 57, 51, 62, 58],
    [role],
  );

  const unitScopeOptions = availability.units
    .filter((unit) =>
      authenticatedRole === "super" || authenticatedRole === "unit",
    )
    .map((unit) => ({ label: unit.name, value: authenticatedRole === "unit" ? `unit:${unit.id}` : `Unit: ${unit.name}` }));
  const audienceScopeOptions = availability.audiences
    .filter((audience) => {
      if (authenticatedRole === "super") return true;
      if (authenticatedRole === "unit") return availability.units.some((unit) => unit.id === audience.unitId) && (audienceUnitId === null || audience.unitId === audienceUnitId);
      return true;
    })
    .map((audience) => ({ label: audience.name, value: `Audience: ${audience.name}` }));
  const accessibleAudienceIds = useMemo(() => availability.audiences
    .filter((audience) => {
      if (authenticatedRole === "super") return true;
      if (authenticatedRole === "unit") {
        return availability.units.some((unit) => unit.id === audience.unitId) && (audienceUnitId === null || audience.unitId === audienceUnitId);
      }
      return true;
    })
    .map((audience) => audience.id), [authenticatedRole, availability.audiences, availability.units, audienceUnitId]);
  const scopeOptions: SelectOption[] = role === "super"
    ? [{ label: loginContext?.organizationName || "Organisation", value: loginContext?.organizationName || "Organisation" }]
    : role === "unit"
      ? unitScopeOptions
      : audienceScopeOptions;
  const activeScope =
    availability.unitsError && role === "unit" ? "Unit unavailable" :
    scopeOptions.length === 0 && !availability.loading
      ? "No assigned scope"
      : selectedScope || scopeOptions[0]?.value || "Loading scope...";
  const unitDashboardScopeId = role === "unit"
    ? availability.units.find((unit) => (authenticatedRole === "unit" ? `unit:${unit.id}` : `Unit: ${unit.name}`) === activeScope)?.id
    : undefined;
  const audienceDashboardScopeId = role === "audience"
    ? availability.audiences.find((audience) => `Audience: ${audience.name}` === activeScope)?.id
    : undefined;

  const compactScopeLabel = role === "unit" ? unitScopeOptions.find((item) => item.value === activeScope)?.label ?? activeScope : activeScope.includes(":") ? activeScope.split(":")[1]?.trim() || activeScope : activeScope;

  function handleScopeChange(value: string) {
    if (!scopeOptions.some((option) => option.value === value)) return;
    setSelectedScope(value);
    const storageKey = `${ACTIVE_SCOPE_STORAGE_PREFIX}:${loginContext?.organizationId ?? "unknown"}:${role}`;
    window.sessionStorage.setItem(storageKey, value);
    if (role === "unit" && requestedUnitId) {
      const next = new URLSearchParams(searchParams.toString());
      next.delete("unitId");
      router.replace(`${window.location.pathname}${next.size ? `?${next}` : ""}`);
    }
  }

  const roleOptions: SelectOption[] = getAccessibleDashboardRoles(
    authenticatedRole ?? role,
  ).map((accessibleRole) => ({
    label: roleConfigs[accessibleRole].roleLabel,
    value: accessibleRole,
  }));

  const assignedUnitScopeMissing =
    authenticatedRole === "unit" && !availability.loading && !availability.unitsError && availability.units.length === 0;
  const assignedAudienceScopeMissing =
    authenticatedRole === "audience" && !availability.loading && audienceScopeOptions.length === 0;
  const shouldShowUnitEmptyState =
    role === "unit" &&
    !availability.loading &&
    !availability.unitsError && (authenticatedRole === "super" ? unitScopeOptions.length === 0 : assignedUnitScopeMissing);
  const shouldShowAudienceEmptyState =
    role === "audience" &&
    !availability.loading &&
    (authenticatedRole === "audience"
      ? assignedAudienceScopeMissing
      : audienceScopeOptions.length === 0);
  const scopeKind = role === "audience" ? "audience" : "unit";
  const scopeVerificationError = role === "unit"
    ? availability.unitsError
    : role === "audience"
      ? availability.audiencesError
      : false;
  const restrictedAdminScopeMissing = assignedUnitScopeMissing || assignedAudienceScopeMissing;
  const navigationDisabled =
    authenticatedRole === "unit" || authenticatedRole === "audience"
      ? availability.loading || (authenticatedRole === "unit" && availability.unitsError) || restrictedAdminScopeMissing
      : false;
  const canCreateInEmptyState =
    authenticatedRole === "super" ||
    (authenticatedRole === "unit" && role === "audience" && unitScopeOptions.length > 0);

  return (
    <main
      className={cn(
        "h-screen overflow-hidden transition-colors",
        "bg-background text-foreground",
      )}
    >
      <div className="flex h-screen">
        <ShowcaseSidebar
          darkMode={darkMode}
          sidebarCollapsed={sidebarCollapsed}
          role={role}
          navMain={navMain}
          navBottom={navBottom}
          expandedGroups={expandedGroups}
          onToggleGroup={(label, hasChildren) => {
            if (sidebarCollapsed || !hasChildren) {
              return;
            }

            setExpandedGroups((current) => ({
              ...current,
              [`${role}-${label}`]: !current[`${role}-${label}`],
            }));
          }}
          themePreference={themePreference}
          onThemeChange={handleThemeChange}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          navigationDisabled={navigationDisabled}
        />

        <div className="min-w-0 flex flex-1 flex-col overflow-hidden">
          <ShowcaseNavbar
            darkMode={darkMode}
            role={role}
            roleLabel={roleConfigs[authenticatedRole ?? role].roleLabel}
            accountName={loginContext?.profileName || loginContext?.firstName || "Admin"}
            accountEmail={loginContext?.email || ""}
            roleOptions={roleOptions}
            activeScope={activeScope}
            compactScopeLabel={compactScopeLabel}
            scopeOptions={scopeOptions}
            onRoleChange={(value) => {
              const nextRole = value as RoleKey;
              if (
                !authenticatedRole ||
                !getAccessibleDashboardRoles(authenticatedRole).includes(nextRole)
              ) {
                return;
              }

              setRole(nextRole);
              if (authenticatedRole === "unit" && nextRole === "audience") {
                setAudienceUnitId(unitDashboardScopeId ?? null);
              }
              setSelectedScope(
                nextRole === "super"
                  ? loginContext?.organizationName || "Organisation"
                  : "Loading scope...",
              );
              router.push(`/dashboard?view=${nextRole}`);
            }}
            onScopeChange={handleScopeChange}
            onToggleSidebar={() => {
              if (window.innerWidth < 1024) {
                setMobileSidebarOpen(true);
                return;
              }

              setSidebarCollapsed((current) => !current);
            }}
            onLogout={() => {
              void handleLogout();
            }}
            isLoggingOut={isLoggingOut}
            settingsHref={`/dashboard/settings${dashboardViewQuery}`}
            searchIdentity={loginContext ? { organizationId: loginContext.organizationId, userId: loginContext.userId, unitId: unitDashboardScopeId, audienceId: audienceDashboardScopeId } : undefined}
            scopeForSearchResult={(item: TenantSearchResult) => role === "super" ? undefined : role === "unit"
              ? unitScopeOptions.find((option) => option.value === (authenticatedRole === "unit" ? `unit:${item.unit_id ?? item.id}` : `Unit: ${availability.units.find((unit) => unit.id === item.unit_id)?.name}`))?.value
              : audienceScopeOptions.find((option) => option.value === `Audience: ${availability.audiences.find((audience) => audience.id === (item.audience_id ?? item.id))?.name}`)?.value}
            navigationDisabled={navigationDisabled}
          />

          <div className="scrollbar-dashboard min-h-0 flex-1 overflow-y-auto px-4 pb-10 sm:px-6 lg:px-8">
            {subscriptionDenial ? <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100"><span className="flex-1">{{ trial_expired: "Your trial has ended.", subscription_expired: "Your subscription has expired.", plan_limit_reached: "Your current plan limit has been reached.", feature_not_in_plan: "This feature is not included in your plan." }[subscriptionDenial] ?? "This action is unavailable under the current subscription."} {authenticatedRole === "super" ? "Manage your subscription to continue." : "Contact your Super Admin to manage the subscription."}</span>{authenticatedRole === "super" ? <a className="font-semibold underline" href="/dashboard/subscription">Subscription</a> : null}<button type="button" className="font-semibold underline" onClick={() => setSubscriptionDenial(null)}>Dismiss</button></div> : null}
            {role !== "super" && availability.loading && !unitDashboardScopeId && !audienceDashboardScopeId ? (
              <DashboardScopeState
                darkMode={darkMode}
                state="loading"
                scopeLabel={scopeKind}
              />
            ) : role !== "super" && scopeVerificationError && !unitDashboardScopeId && !audienceDashboardScopeId ? (
              <DashboardScopeState
                darkMode={darkMode}
                state={role === "unit" && availability.unitsStatus === 401 ? "unauthorized" : role === "unit" && availability.unitsStatus === 403 ? "permission" : "error"}
                scopeLabel={scopeKind}
                onRetry={() => setAvailabilityRequest((current) => current + 1)}
              />
            ) : activeSection === "dashboard" && (shouldShowUnitEmptyState || shouldShowAudienceEmptyState) ? (
              <InheritedDashboardEmptyState
                darkMode={darkMode}
                kind={shouldShowUnitEmptyState ? "unit" : "audience"}
                noAssignedUnit={shouldShowUnitEmptyState && authenticatedRole === "unit"}
                canCreate={canCreateInEmptyState}
                hasUnits={availability.units.length > 0}
                onPrimaryAction={() => router.push(
                  shouldShowUnitEmptyState || availability.units.length === 0
                    ? "/dashboard/units"
                    : "/dashboard/audience",
                )}
              />
            ) : activeSection === "units" ? (
              <UnitsWorkspace
                darkMode={darkMode}
                role={role}
                accessRole={authenticatedRole ?? role}
                allowedUnitIds={authenticatedRole === "unit" ? availability.units.map((unit) => unit.id) : loginContext?.unitScope ?? EMPTY_SCOPE_IDS}
                view={unitWorkspaceView}
                selectedUnitId={authenticatedRole === "unit" ? unitDashboardScopeId : selectedUnitId}
              />
            ) : activeSection === "audience" ? (
              <AudienceWorkspace
                key={`${role}:${unitDashboardScopeId ?? audienceDashboardScopeId ?? "pending"}`}
                darkMode={darkMode}
                role={role}
                accessRole={authenticatedRole ?? role}
                allowedUnitIds={authenticatedRole === "unit" ? availability.units.map((unit) => unit.id) : loginContext?.unitScope ?? EMPTY_SCOPE_IDS}
                allowedAudienceIds={accessibleAudienceIds}
                selectedUnitId={unitDashboardScopeId}
                selectedAudienceId={audienceDashboardScopeId}
              />
            ) : activeSection === "users" ? (
              <UsersWorkspace
                key={`${role}:${unitDashboardScopeId ?? audienceDashboardScopeId ?? "pending"}`}
                darkMode={darkMode}
                accessRole={authenticatedRole ?? role}
                dashboardRole={role}
                selectedUnitId={unitDashboardScopeId}
                selectedAudienceId={audienceDashboardScopeId}
                allowedUnitIds={authenticatedRole === "unit" ? availability.units.map((unit) => unit.id) : loginContext?.unitScope ?? EMPTY_SCOPE_IDS}
                allowedAudienceIds={accessibleAudienceIds}
              />
            ) : activeSection === "sessions" ? (
              <SessionsWorkspace
                key={`${role}:${unitDashboardScopeId ?? audienceDashboardScopeId ?? "pending"}`}
                darkMode={darkMode}
                role={role}
                accessRole={authenticatedRole ?? role}
                selectedUnitId={unitDashboardScopeId}
                allowedAudienceIds={accessibleAudienceIds}
                selectedAudienceId={audienceDashboardScopeId}
              />
            ) : activeSection === "attendance" ? (
              <AttendanceWorkspace
                key={`${role}:${unitDashboardScopeId ?? audienceDashboardScopeId ?? "pending"}`}
                darkMode={darkMode}
                accessRole={authenticatedRole ?? role}
                dashboardRole={role}
                selectedUnitId={unitDashboardScopeId}
                allowedUnitIds={authenticatedRole === "unit" ? availability.units.map((unit) => unit.id) : loginContext?.unitScope ?? EMPTY_SCOPE_IDS}
                allowedAudienceIds={accessibleAudienceIds}
                initialAudienceId={audienceDashboardScopeId}
              />
            ) : activeSection === "reports" ? (
              <ReportsWorkspace key={`${role}:${unitDashboardScopeId ?? audienceDashboardScopeId ?? "pending"}`} darkMode={darkMode} accessRole={authenticatedRole ?? role} dashboardRole={role} selectedUnitId={unitDashboardScopeId} selectedAudienceId={audienceDashboardScopeId} allowedUnitIds={authenticatedRole === "unit" ? availability.units.map((unit) => unit.id) : loginContext?.unitScope ?? EMPTY_SCOPE_IDS} allowedAudienceIds={accessibleAudienceIds} />
            ) : activeSection === "subscription" ? (
              <SubscriptionWorkspace darkMode={darkMode} expired={searchParams.get("state") === "expired"} />
            ) : activeSection === "settings" ? (
              <SettingsWorkspace darkMode={darkMode} organizationName={loginContext?.organizationName} accessRole={authenticatedRole} onProfileSaved={(profile) => setLoginContext((current) => current ? { ...current, firstName: profile.first_name, profileName: profile.full_name?.trim() || [profile.first_name, profile.last_name].filter(Boolean).join(" ") } : current)} />
            ) : role === "super" ? (
              <SuperAdminDashboard
                darkMode={darkMode}
                activeScope={activeScope}
                userName={dashboardUserName}
              />
            ) : role === "unit" ? (
              <UnitAdminDashboard
                darkMode={darkMode}
                activeScope={compactScopeLabel}
                unitId={unitDashboardScopeId}
                userName={dashboardUserName}
              />
            ) : role === "audience" ? (
              <AudienceAdminDashboard
                darkMode={darkMode}
                audienceId={audienceDashboardScopeId}
                activeScope={activeScope}
                assignedAudienceOptions={scopeOptions}
                userName={dashboardUserName}
                onAudienceChange={handleScopeChange}
              />
            ) : (
              <>
                <div className="flex items-start justify-between gap-4 py-4">
                  <div>
                    <h1
                      className={cn(
                        "text-4xl font-semibold tracking-[-0.04em]",
                        darkMode ? "text-white" : "text-black",
                      )}
                    >
                      {config.pageTitle}
                    </h1>
                    <p
                      className={cn(
                        "mt-1 text-sm",
                        darkMode ? "text-slate-300" : "text-slate-500",
                      )}
                    >
                      {config.pageSubtitle}
                    </p>
                    <div
                      className={cn(
                        "mt-4 inline-flex min-h-11 items-center rounded-xl border px-4 py-2 text-sm font-semibold",
                        darkMode
                          ? "border-slate-700 bg-slate-900 text-[#8fd3cf]"
                          : "border-[#cfeeed] bg-[#edf9f8] text-[#0f766e]",
                      )}
                    >
                      {activeScope}
                    </div>
                  </div>
                </div>

                {role === "audience" ? (
                  <AudienceMetrics metrics={config.metrics} darkMode={darkMode} />
                ) : (
                  <RoleMetrics metrics={config.metrics} darkMode={darkMode} />
                )}

                {config.quickActionsPanel ? (
                  <div className="mt-5">
                    <QuickActionsCard
                      panel={config.quickActionsPanel}
                      darkMode={darkMode}
                    />
                  </div>
                ) : null}

                {config.audienceLivePanel ? (
                  <AudienceLivePanelMatch
                    panel={config.audienceLivePanel}
                    darkMode={darkMode}
                  />
                ) : (
                  <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_320px]">
                    <TrendCard
                      title={config.trendTitle}
                      subtitle={config.trendSubtitle}
                      darkMode={darkMode}
                      heights={chartHeights}
                      role={role}
                    />
                    <PerformanceCard
                      title={config.performanceTitle}
                      subtitle={config.performanceSubtitle}
                      bars={config.performanceBars}
                      darkMode={darkMode}
                    />
                  </div>
                )}

                <div className="mt-5">
                  <SessionCard config={config} darkMode={darkMode} role={role} />
                </div>

                {config.provisioningPanel ? (
                  <div className="mt-5">
                    <ProvisioningVisibilityCard
                      panel={config.provisioningPanel}
                      darkMode={darkMode}
                    />
                  </div>
                ) : null}

                {config.disputeSlaPanel ? (
                  <div className="mt-5">
                    <DisputeSlaCard panel={config.disputeSlaPanel} darkMode={darkMode} />
                  </div>
                ) : null}

                {config.systemHealthPanel ? (
                  <div className="mt-5">
                    <SystemHealthCard
                      panel={config.systemHealthPanel}
                      darkMode={darkMode}
                    />
                  </div>
                ) : null}

                {config.actionQueuePanel ? (
                  <div className="mt-5">
                    <ActionQueueCard
                      panel={config.actionQueuePanel}
                      darkMode={darkMode}
                    />
                  </div>
                ) : null}

                {config.sessionIntegrityPanel ? (
                  <div className="mt-5">
                    <SessionIntegrityCard
                      panel={config.sessionIntegrityPanel}
                      darkMode={darkMode}
                    />
                  </div>
                ) : null}

                {config.savedViewsPanel ? (
                  <div className="mt-5">
                    <SavedViewsCard
                      panel={config.savedViewsPanel}
                      darkMode={darkMode}
                    />
                  </div>
                ) : null}

                <div className="mt-5 grid gap-5 xl:grid-cols-2">
                  <SimpleListCard
                    title={config.lowerLeftTitle}
                    subtitle={config.lowerLeftSubtitle}
                    items={config.lowerLeftItems}
                    footer={config.lowerLeftFooter}
                    darkMode={darkMode}
                    showAction={role !== "audience"}
                  />
                  <SimpleListCard
                    title={config.lowerRightTitle}
                    subtitle={config.lowerRightSubtitle}
                    items={config.lowerRightItems}
                    footer={config.lowerRightFooter}
                    darkMode={darkMode}
                    supportStyle={config.lowerRightTitle === "Support Tickets"}
                    billingStyle={config.lowerRightTitle === "Billing Overview"}
                  />
                </div>

                {config.extraBottomLeftItems && config.extraBottomRightItems ? (
                  <div className="mt-5 grid gap-5 xl:grid-cols-2">
                    <SimpleListCard
                      title={config.extraBottomLeftTitle ?? ""}
                      subtitle={config.extraBottomLeftSubtitle ?? ""}
                      items={config.extraBottomLeftItems}
                      footer={config.extraBottomLeftFooter}
                      darkMode={darkMode}
                    />
                    <SimpleListCard
                      title={config.extraBottomRightTitle ?? ""}
                      subtitle={config.extraBottomRightSubtitle ?? ""}
                      items={config.extraBottomRightItems}
                      footer={config.extraBottomRightFooter}
                      darkMode={darkMode}
                      supportStyle
                    />
                  </div>
                ) : null}

                {config.reportFilters ? (
                  <ReportCard
                    reportFilters={config.reportFilters}
                    darkMode={darkMode}
                  />
                ) : null}
              </>
            )}

            <div className={cn("mt-10 text-center text-sm text-slate-400")}>
              Copyright © SYNKUP Admin Panel - v1.0
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
