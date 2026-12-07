"use client";

import { memo, useEffect, useState } from "react";
import { CalendarClock, ShieldCheck, Users, Activity, Play, FolderOpen, FileSpreadsheet, ShieldAlert } from "lucide-react";
import { getAudienceAdminDashboard, type AudienceAdminDashboardResponse, type AudienceDashboardSession } from "@/features/dashboard/api/audience-admin-dashboard";
import { renderWidgetState } from "@/features/dashboard/components/super-admin/DashboardStates";

import { AttentionPanel } from "@/features/dashboard/components/super-admin/AttentionPanel";
import { DashboardSection } from "@/features/dashboard/components/super-admin/DashboardSection";
import { QuickActions } from "@/features/dashboard/components/super-admin/QuickActions";
import { RecentActivity } from "@/features/dashboard/components/super-admin/RecentActivity";
import {
  AudienceLivePanelMatch,
  AudienceMetrics,
  type SelectOption,
} from "@/features/dashboard/components/showcase";

import { AudienceDashboardHeader } from "./AudienceDashboardHeader";
import { TodayAudienceSessions } from "./TodayAudienceSessions";
import { DashboardLoadingLayout } from "@/features/dashboard/components/showcase/DashboardLoadingLayout";
import { dashboardCacheKey } from "@/features/dashboard/components/showcase/dashboard-cache";
import { DashboardFreshness } from "@/features/dashboard/components/showcase/DashboardFreshness";

const dashboardCache = new Map<string, AudienceAdminDashboardResponse>();
const quickActions = [
  { id: "create-session", title: "Manage sessions", icon: Play },
  { id: "view-members", title: "View members", icon: Users },
  { id: "view-attendance", title: "View attendance", icon: FolderOpen },
  { id: "export-report", title: "View reports", icon: FileSpreadsheet },
  { id: "review-issues", title: "Review attendance", icon: ShieldAlert },
];

function greetingFor(name: string) {
  const hour = new Date().getHours();
  const prefix = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  return `${prefix}, ${name.split(" ")[0]?.trim() || "Admin"}`;
}

type AudienceAdminDashboardProps = {
  darkMode: boolean;
  audienceId?: number;
  activeScope: string;
  assignedAudienceOptions: SelectOption[];
  userName?: string;
  onAudienceChange: (value: string) => void;
};

function AudienceAdminDashboardComponent({
  darkMode,
  audienceId,
  activeScope,
  assignedAudienceOptions,
  userName = "Admin",
  onAudienceChange,
}: AudienceAdminDashboardProps) {
  const [response, setResponse] = useState<AudienceAdminDashboardResponse | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const [reload, setReload] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    if (!audienceId) return;
    let active = true;
    const key = dashboardCacheKey("audience", audienceId);
    queueMicrotask(() => { if (active) { setResponse(dashboardCache.get(key) ?? null); setError(null); setRefreshing(true); } });
    void getAudienceAdminDashboard(audienceId).then((result) => {
      if (!active) return;
      setRefreshing(false);
      if (result.success) { dashboardCache.set(key, result.data); setResponse(result.data); setError(null); }
      else {
        if (result.status === 401 || result.status === 403) { dashboardCache.delete(key); setResponse(null); }
        setError(result);
      }
    });
    return () => { active = false; };
  }, [audienceId, reload]);

  if (audienceId && !error && (!response || response.scope.audience_id !== audienceId)) return <DashboardLoadingLayout darkMode={darkMode} label="Loading audience dashboard" />;

  if (!audienceId || !response || response.scope.audience_id !== audienceId) return (
    <div className="py-4">{renderWidgetState({
      darkMode,
      state: !audienceId ? "empty" : error ? error.status === 401 || error.status === 403 ? "permission" : "error" : "loading",
      title: !audienceId ? "Select an audience" : error ? "Unable to load the audience dashboard" : "Loading audience dashboard",
      description: !audienceId ? "Select an accessible audience to view its dashboard." : error?.message ?? "Fetching data for the selected audience.",
      onRetry: audienceId ? () => { setError(null); setReload((value) => value + 1); } : undefined,
    })}</div>
  );

  const sessions = response.session_activity?.today_sessions ?? [];
  const metrics = [
    { title: "Audience Members", value: response.summary?.total_members?.toLocaleString() ?? "—", icon: <Users className="h-5 w-5" /> },
    { title: "Live Sessions", value: response.summary?.active_sessions?.toLocaleString() ?? "—", icon: <Activity className="h-5 w-5" /> },
    { title: "Upcoming Sessions", value: response.summary?.upcoming_sessions?.toLocaleString() ?? "—", icon: <CalendarClock className="h-5 w-5" /> },
    { title: "Attendance Rate", value: response.summary?.attendance_rate === undefined ? "—" : `${response.summary.attendance_rate.toFixed(1)}%`, icon: <ShieldCheck className="h-5 w-5" /> },
  ];
  const formatTime = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-NG", { hour: "numeric", minute: "2-digit" }).format(date);
  };
  const mapSession = (item: AudienceDashboardSession) => ({
    id: item.id, title: item.name, audienceName: item.audience_name,
    startsAt: formatTime(item.starts_at), endsAt: formatTime(item.ends_at),
    status: ({ active: "live", ready_to_start: "upcoming", scheduled: "upcoming", completed: "completed", locked: "locked", archived: "archived", cancelled: "archived", expired: "archived" } as Record<string, "live" | "upcoming" | "completed" | "locked" | "archived">)[item.display_status] ?? "upcoming",
    checkedInCount: item.present_count + item.late_count,
    expectedCount: item.expected_count, lateCount: item.late_count,
  });
  const mappedSessions = sessions.filter((item) => item.audience_id === audienceId).map(mapSession);
  const live = response.session_activity?.active_sessions.find((item) => item.audience_id === audienceId);
  const attentionItems = (response.attention_required ?? []).map((item) => ({
    id: item.id, title: item.title, description: item.description,
    severity: (item.severity === "critical" ? "critical" : "medium") as "critical" | "medium",
    time: item.occurred_at ? new Date(item.occurred_at).toLocaleString("en-NG") : "Recently",
    actionLabel: "Review", actionType: item.type,
    reference: item.action_url ? { action_url: item.action_url } : null,
  }));
  const activity = (response.recent_activity ?? []).map((item) => ({
    id: item.id, title: item.title, subject: [item.actor_name, item.description].filter(Boolean).join(" · ") || "Audience activity",
    time: item.occurred_at ? new Date(item.occurred_at).toLocaleString("en-NG") : "Recently",
    tone: "info" as const,
  }));

  return (
    <div className="space-y-6 py-4">
      {error ? <p role="status" className="text-sm text-amber-700 dark:text-amber-300">Could not refresh the dashboard. Showing the last loaded data. {error.message}</p> : refreshing ? <span role="status" className="sr-only">Updating dashboard</span> : null}
      <DashboardFreshness generatedAt={response.generated_at} refreshing={refreshing} />
      <AudienceDashboardHeader
        darkMode={darkMode}
        greeting={greetingFor(userName)}
        audienceName={response.scope.audience_name ?? assignedAudienceOptions.find((option) => option.value === activeScope)?.label ?? "Audience"}
        unitName={response.scope.unit_name ?? ""}
        organisationName={response.scope.tenant_name ?? ""}
        currentDate={response.generated_at ? new Date(response.generated_at).toLocaleDateString("en-NG") : new Date().toLocaleDateString("en-NG")}
        statusMessage={`${response.summary?.active_sessions ?? 0} live sessions and ${response.summary?.upcoming_sessions ?? 0} upcoming sessions.`}
        audienceOptions={assignedAudienceOptions}
        onAudienceChange={onAudienceChange}
      />
      
      <DashboardSection darkMode={darkMode}>
        <AudienceMetrics metrics={metrics} darkMode={darkMode} />
      </DashboardSection>

      <DashboardSection darkMode={darkMode}>
        {live ? (
          <AudienceLivePanelMatch panel={{ title: live.name, timer: `${formatTime(live.starts_at)} - ${formatTime(live.ends_at)}`, progress: Math.max(0, Math.min(100, live.attendance_rate)), summary: `${live.present_count + live.late_count} / ${live.expected_count} checked in`, primaryAction: "View Session", secondaryAction: "View Attendance" }} darkMode={darkMode} sessionHref={`/dashboard/sessions?view=audience&sessionId=${encodeURIComponent(live.id)}`} attendanceHref={`/dashboard/attendance?view=audience&sessionId=${encodeURIComponent(live.id)}`} />
        ) : renderWidgetState({ darkMode, state: "empty", title: "No live session", description: "There is no active session for this audience right now." })}
      </DashboardSection>

      <DashboardSection
        darkMode={darkMode}
        title="Attention Required"
        subtitle="Issues requiring action for the selected audience."
      >
        <AttentionPanel darkMode={darkMode} items={attentionItems} role="audience" />
      </DashboardSection>

      <DashboardSection darkMode={darkMode}>
        <TodayAudienceSessions darkMode={darkMode} sessions={mappedSessions} state={mappedSessions.length ? "default" : "empty"} />
      </DashboardSection>

      <DashboardSection darkMode={darkMode}>
        <RecentActivity darkMode={darkMode} items={activity} state={activity.length ? "default" : "empty"} />
      </DashboardSection>

      <DashboardSection
        darkMode={darkMode}
        title="Quick Actions"
        subtitle="Audience-scoped shortcuts for your most common tasks."
      >
        <QuickActions darkMode={darkMode} actions={quickActions} role="audience" />
      </DashboardSection>
    </div>
  );
}

export const AudienceAdminDashboard = memo(AudienceAdminDashboardComponent);
