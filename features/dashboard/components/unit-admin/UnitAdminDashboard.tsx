"use client";

import { memo, useCallback, useEffect, useMemo, useState } from "react";

import {
  PerformanceCard,
  TrendCard,
  roleConfigs,
} from "@/features/dashboard/components/showcase";
import type { UnitAdminDashboardResponse } from "@/features/dashboard/api/unit-admin-dashboard";
import { getUnitAdminDashboard } from "@/features/dashboard/api/unit-admin-dashboard";
import { AttentionPanel } from "@/features/dashboard/components/super-admin/AttentionPanel";
import { DashboardSection } from "@/features/dashboard/components/super-admin/DashboardSection";
import { QuickActions } from "@/features/dashboard/components/super-admin/QuickActions";
import { RecentActivity } from "@/features/dashboard/components/super-admin/RecentActivity";
import { renderWidgetState } from "@/features/dashboard/components/super-admin/DashboardStates";

import { mapUnitAdminDashboardData } from "./adapters";
import { UnitAdminHeader } from "./UnitAdminHeader";
import { UnitOverviewMetrics } from "./UnitOverviewMetrics";
import { UnitSessionWorkspace } from "./UnitSessionWorkspace";
import { DashboardLoadingLayout } from "@/features/dashboard/components/showcase/DashboardLoadingLayout";
import { dashboardCacheKey } from "@/features/dashboard/components/showcase/dashboard-cache";
import { DashboardFreshness } from "@/features/dashboard/components/showcase/DashboardFreshness";

const dashboardCache = new Map<string, UnitAdminDashboardResponse>();

type UnitAdminDashboardProps = {
  darkMode: boolean;
  activeScope: string;
  unitId?: number;
  userName?: string;
};

function UnitAdminDashboardComponent({
  darkMode,
  activeScope,
  unitId,
  userName = "Admin",
}: UnitAdminDashboardProps) {
  const config = roleConfigs.unit;
  const [response, setResponse] = useState<UnitAdminDashboardResponse | null>(null);
  const [requestState, setRequestState] = useState<"loading" | "error" | "permission" | "default">("loading");
  const [requestMessage, setRequestMessage] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const retry = useCallback(() => setReloadKey((current) => current + 1), []);

  useEffect(() => {
    let active = true;
    const key = dashboardCacheKey("unit", unitId);
    queueMicrotask(() => { if (active) { setResponse(dashboardCache.get(key) ?? null); setRequestState("loading"); } });

    void getUnitAdminDashboard(unitId).then((result) => {
      if (!active) return;
      if (!result.success) {
        if (result.status === 401 || result.status === 403) { dashboardCache.delete(key); setResponse(null); }
        setRequestMessage(result.message);
        setRequestState(result.status === 401 || result.status === 403 ? "permission" : "error");
        return;
      }
      dashboardCache.set(key, result.data);
      setResponse(result.data);
      setRequestMessage("");
      setRequestState("default");
    });

    return () => { active = false; };
  }, [reloadKey, unitId]);

  const data = useMemo(
    () => response && (unitId === undefined || response.scope.unit_id === unitId)
      ? mapUnitAdminDashboardData({ response, userName }) : null,
    [response, userName, unitId],
  );

  if (!data) {
    if (requestState === "loading") return <DashboardLoadingLayout darkMode={darkMode} label="Loading Unit Admin dashboard" />;
    return (
      <div className="space-y-6 py-4">
        {renderWidgetState({
          darkMode,
          state: requestState === "default" ? "error" : requestState,
          title: requestState === "permission" ? "Unit Admin access is required" : "Unable to load the dashboard",
          description: requestMessage || `Try loading the dashboard for ${activeScope} again.`,
          onRetry: retry,
        })}
      </div>
    );
  }

  return (
    <div className="space-y-6 py-4">
      {requestState === "loading" ? <span role="status" className="sr-only">Updating dashboard</span> : null}
      {requestState === "error" ? <p role="status" className="text-sm text-amber-700 dark:text-amber-300">Could not refresh the dashboard. Showing the last loaded data. {requestMessage}</p> : null}
      <DashboardFreshness generatedAt={response?.generated_at} refreshing={requestState === "loading"} />
      <UnitAdminHeader
        darkMode={darkMode}
        greeting={data.greeting}
        unitName={data.unitName}
        organisationName={data.organisationName}
        currentDate={data.currentDate}
        statusMessage={data.statusMessage}
        actions={data.headerActions}
      />

      <DashboardSection darkMode={darkMode}>
        <UnitOverviewMetrics metrics={data.metrics} />
      </DashboardSection>

      <DashboardSection
        darkMode={darkMode}
        title="Attention Required"
        subtitle="Review attendance, user, and audience issues that need unit action."
      >
        {data.attentionItems.length > 0 ? (
          <AttentionPanel darkMode={darkMode} items={data.attentionItems} role="unit" />
        ) : (
          renderWidgetState({ darkMode, state: "success", title: "Nothing needs attention", description: "There are no unit issues requiring action right now." })
        )}
      </DashboardSection>

      <DashboardSection darkMode={darkMode}>
        <UnitSessionWorkspace darkMode={darkMode} sessions={data.sessions} state={data.sessions.length > 0 ? "default" : "empty"} />
      </DashboardSection>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_320px]">
        <TrendCard
          title={config.trendTitle}
          subtitle={config.trendSubtitle}
          darkMode={darkMode}
          heights={data.trendHeights}
          labels={data.trendLabels}
          role="unit"
        />
        <PerformanceCard
          title={config.performanceTitle}
          subtitle={config.performanceSubtitle}
          bars={data.performanceBars}
          darkMode={darkMode}
        />
      </div>

      <DashboardSection darkMode={darkMode}>
        <RecentActivity darkMode={darkMode} items={data.activity} state={data.activity.length > 0 ? "default" : "empty"} />
      </DashboardSection>

      <DashboardSection
        darkMode={darkMode}
        title="Quick Actions"
        subtitle="Fast access to the most common unit workflows."
      >
        <QuickActions darkMode={darkMode} actions={data.quickActions} role="unit" />
      </DashboardSection>
    </div>
  );
}

export const UnitAdminDashboard = memo(UnitAdminDashboardComponent);
