"use client";

import { DataTable } from "@/components/ui/DataTable";
import { DataTablePanel } from "@/components/ui/DataTablePanel";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { TablePagination } from "@/components/ui/TablePagination";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, FileText, LoaderCircle, Plus, X } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { DashboardToast, type DashboardToastTone } from "@/components/ui/DashboardToast";
import { readTenantLoginContext } from "@/lib/auth/tenant-session";
import { getTenantAudiences, type TenantAudience } from "@/features/dashboard/api/tenant-audiences";
import type { RoleKey } from "../types";
import { createTenantReport, downloadTenantReport, getTenantReports, type TenantReport, type TenantReportStatus, type TenantReportType } from "@/features/dashboard/api/tenant-reports";
import { getTenantUnits, type TenantUnitListItem } from "@/features/dashboard/api/tenant-units";
import { getUnitAdminDashboard } from "@/features/dashboard/api/unit-admin-dashboard";
import { cn } from "@/utils";

import { CompactSelect } from "../cards/ShowcaseParts";
import { UnitsPageHeader } from "../units/sections/UnitsPageHeader";
import { TableFilterBar } from "../units/shared";

const typeLabels: Record<TenantReportType, string> = { attendance_summary: "Attendance Summary", audience_report: "Audience Report", unit_overview: "Unit Overview", user_roster: "User Roster" };
const scopeLabels = { organization: "Organization-Wide", unit: "Unit Restricted", audience: "Audience Restricted" };
const reportListCache = new Map<string, { reports: TenantReport[]; count: number }>();
type ReportUnitOption = Pick<TenantUnitListItem, "unit_id" | "name">;

function ReportStatusPill({ status }: { status: TenantReportStatus }) {
  const styles = { ready: "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300", expired: "bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300", failed: "bg-rose-50 text-rose-700 dark:bg-rose-400/10 dark:text-rose-300", generating: "bg-sky-50 text-sky-700 dark:bg-sky-400/10 dark:text-sky-300" };
  return <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-[0.08em]", styles[status])}>{status === "ready" ? <CheckCircle2 className="h-3.5 w-3.5" /> : status === "generating" ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}{status}</span>;
}

function formatDate(value: string | null) { return value ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "—"; }
function rangeStart(value: string) { const date = new Date(); date.setDate(date.getDate() - Number(value)); return date.toISOString().slice(0, 10); }

export function ReportsWorkspace({ darkMode, accessRole, dashboardRole, selectedUnitId, selectedAudienceId, allowedUnitIds, allowedAudienceIds }: { darkMode: boolean; accessRole: RoleKey; dashboardRole: RoleKey; selectedUnitId?: number; selectedAudienceId?: number; allowedUnitIds: number[]; allowedAudienceIds: number[] }) {
  const [reports, setReports] = useState<TenantReport[]>([]);
  const [count, setCount] = useState(0);
  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [status, setStatus] = useState("all");
  const [range, setRange] = useState("30");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [listError, setListError] = useState("");
  const [showGenerator, setShowGenerator] = useState(false);
  const [reportType, setReportType] = useState<TenantReportType>("attendance_summary");
  const [scope, setScope] = useState<"organization" | "unit" | "audience">(accessRole === "super" ? "organization" : accessRole === "unit" ? "unit" : "audience");
  const [unitId, setUnitId] = useState("");
  const [audienceId, setAudienceId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [units, setUnits] = useState<ReportUnitOption[]>([]);
  const [audiences, setAudiences] = useState<TenantAudience[]>([]);
  const [requesting, setRequesting] = useState(false);
  const [retryingReportId, setRetryingReportId] = useState<number | null>(null);
  const [downloadingReportId, setDownloadingReportId] = useState<number | null>(null);
  const [downloadError, setDownloadError] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [toastTone, setToastTone] = useState<DashboardToastTone>("success");
  const requestSequence = useRef(0);
  const [displayedKey, setDisplayedKey] = useState("");
  const scopeReady = dashboardRole === "super" || (dashboardRole === "unit" ? Boolean(selectedUnitId && (accessRole === "super" || allowedUnitIds.includes(selectedUnitId))) : Boolean(selectedAudienceId && (accessRole === "super" || accessRole === "unit" || allowedAudienceIds.includes(selectedAudienceId))));
  const reportVisible = useCallback((report: TenantReport) => dashboardRole === "super" || (dashboardRole === "unit" ? report.unit === selectedUnitId || (report.audience != null && audiences.some((item) => item.audience_id === report.audience && item.unit === selectedUnitId)) : report.audience === selectedAudienceId), [dashboardRole, selectedUnitId, selectedAudienceId, audiences]);

  const params = useMemo(() => ({ page, page_size: 10, search: query || undefined, unit_id: dashboardRole === "unit" ? selectedUnitId : undefined, audience_id: dashboardRole === "audience" ? selectedAudienceId : undefined, report_type: type === "all" ? undefined : type as TenantReportType, status: status === "all" ? undefined : status as TenantReportStatus, generated_after: rangeStart(range), ordering: "-created_at" }), [page, query, range, status, type, dashboardRole, selectedUnitId, selectedAudienceId]);
  const cacheKey = JSON.stringify({ organizationId: readTenantLoginContext()?.organizationId, userId: readTenantLoginContext()?.userId, accessRole, dashboardRole, selectedUnitId, selectedAudienceId, allowedUnitIds, allowedAudienceIds, params });
  const currentScope = displayedKey === cacheKey;
  const visibleReports = currentScope ? reports : [];
  const visibleCount = currentScope ? count : 0;
  const hasGeneratingReports = visibleReports.some((report) => report.status === "generating");

  const loadReports = useCallback(async (silent = false) => {
    const requestId = ++requestSequence.current;
    const cached = scopeReady ? reportListCache.get(cacheKey) : undefined;
    setDisplayedKey(cacheKey);
    if (cached) { setReports(cached.reports); setCount(cached.count); setLoading(false); }
    else { setLoading(true); setReports([]); setCount(0); }
    setListError("");
    setRefreshing(true);
    if (!scopeReady) { setLoading(false); setRefreshing(false); return; }
    const response = await getTenantReports(params);
    if (requestId !== requestSequence.current) return;
    if (response.success) {
      const visible = response.data.results.filter(reportVisible);
      setReports(visible); setCount(response.data.count);
      reportListCache.set(cacheKey, { reports: visible, count: response.data.count });
    } else {
      setListError(response.message);
      if (!cached && !silent) { setReports([]); setCount(0); }
    }
    setLoading(false); setRefreshing(false);
  }, [params, scopeReady, reportVisible, cacheKey]);

  useEffect(() => { const timer = window.setTimeout(() => void loadReports(), 0); return () => window.clearTimeout(timer); }, [loadReports]);
  useEffect(() => {
    let active = true;
    if (!scopeReady) return;
    if (accessRole === "super") {
      void getTenantUnits({ page: 1 }).then((response) => {
        if (active && response.success) setUnits(response.data.data.filter((unit) => dashboardRole === "super" || unit.unit_id === selectedUnitId).map((unit) => ({ unit_id: unit.unit_id, name: unit.name })));
      });
    } else if (accessRole === "unit") {
      void getUnitAdminDashboard().then((response) => {
        if (active && response.success) setUnits(response.data.scope.accessible_units.filter((unit) => allowedUnitIds.includes(unit.id)).map((unit) => ({ unit_id: unit.id, name: unit.name })));
      });
    }
    return () => { active = false; };
  }, [scopeReady, dashboardRole, selectedUnitId, accessRole, allowedUnitIds]);
  useEffect(() => { let active = true; const reset = window.setTimeout(() => setAudiences([]), 0); if (!scopeReady) return () => window.clearTimeout(reset); void getTenantAudiences({ page: 1, page_size: 250, unit_id: dashboardRole === "unit" ? selectedUnitId : undefined }).then((response) => { if (active && response.success) setAudiences(response.data.results.filter((audience) => dashboardRole === "super" || (dashboardRole === "unit" ? audience.unit === selectedUnitId : audience.audience_id === selectedAudienceId))); }); return () => { active = false; window.clearTimeout(reset); }; }, [scopeReady, dashboardRole, selectedUnitId, selectedAudienceId]);
  useEffect(() => { if (!hasGeneratingReports) return; const interval = window.setInterval(() => void loadReports(true), 5000); return () => window.clearInterval(interval); }, [hasGeneratingReports, loadReports]);

  async function generateReport() {
    setToastTone("error");
    if (!scopeReady || (dashboardRole === "unit" && (scope !== "unit" || Number(unitId || selectedUnitId) !== selectedUnitId)) || (dashboardRole === "audience" && (scope !== "audience" || Number(audienceId || selectedAudienceId) !== selectedAudienceId))) { setToast("This report scope is not available in the selected view."); return; }
    if ((accessRole === "audience" && scope !== "audience") || (accessRole === "unit" && scope === "organization")) { setToast("This report scope is not available to your role."); return; }
    let selectedScopeId: number | undefined;
    if (scope !== "organization") {
      const scopeId = Number(scope === "unit" ? (dashboardRole === "unit" ? selectedUnitId : unitId) : (dashboardRole === "audience" ? selectedAudienceId : audienceId));
      if (!Number.isInteger(scopeId) || scopeId < 1) { setToast(`Select a valid ${scope} before generating this report.`); return; }
      selectedScopeId = scopeId;
      if (scope === "unit" && !units.some((unit) => unit.unit_id === scopeId)) { setToast("Select an assigned unit."); return; }
      if (scope === "audience" && !audiences.some((audience) => audience.audience_id === scopeId)) { setToast("Select an assigned audience."); return; }
    }
    if (startDate && endDate && startDate > endDate) { setToast("The start date must be before the end date."); return; }
    setRequesting(true);
    const response = await createTenantReport({ report_type: reportType, scope, unit_id: scope === "unit" ? selectedScopeId : undefined, audience_id: scope === "audience" ? selectedScopeId : undefined, start_date: startDate || null, end_date: endDate || null, requested_format: "csv" });
    setRequesting(false);
    if (!response.success) { setToast(response.message); return; }
    setShowGenerator(false); setToastTone("success"); setToast(`Your report "${response.data.name}" is being generated.`); setPage(1); await loadReports(true);
  }

  async function requestFreshCopy(report: TenantReport) {
    setToastTone("error");
    if (!reportVisible(report)) { setToast("Report unavailable in the selected scope."); return; }
    if ((accessRole === "audience" && report.scope !== "audience") || (accessRole === "unit" && report.scope === "organization")) { setToast("This report scope is not available to your role."); return; }
    setRetryingReportId(report.report_id);
    const startDate = typeof report.filters?.start_date === "string" ? report.filters.start_date : null;
    const endDate = typeof report.filters?.end_date === "string" ? report.filters.end_date : null;
    const response = await createTenantReport({ report_type: report.report_type, scope: report.scope, unit_id: report.scope === "unit" ? report.unit ?? undefined : undefined, audience_id: report.scope === "audience" ? report.audience ?? undefined : undefined, start_date: startDate, end_date: endDate, requested_format: "csv" });
    setRetryingReportId(null);
    if (response.success) setToastTone("success");
    setToast(response.success ? "A fresh copy of this report has been requested." : response.message);
    if (response.success) { setPage(1); await loadReports(true); }
  }

  async function download(report: TenantReport) {
    if (downloadingReportId !== null) return;
    if (!reportVisible(report)) { setDownloadError("Report unavailable in the selected scope."); return; }
    if (!report.download_eligible || !report.download_url) { setDownloadError("This report is not available for download."); return; }
    setDownloadError("");
    setDownloadingReportId(report.report_id);
    try {
      const result = await downloadTenantReport(report);
      if (!result.success) { setDownloadError(result.message); return; }
      const objectUrl = URL.createObjectURL(result.data);
      try {
        const anchor = document.createElement("a");
        anchor.href = objectUrl;
        anchor.download = result.filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      }
    } catch {
      setDownloadError("Unable to save the report. Please try again.");
    } finally {
      setDownloadingReportId(null);
    }
  }

  return <section className="pb-8">
    <div className="flex flex-wrap items-start justify-between gap-5"><UnitsPageHeader darkMode={darkMode} title="Reports" description="Generate and download reports for your selected scope" /><Button disabled={!scopeReady} size="dashboard" onClick={() => { setScope(dashboardRole === "super" ? "organization" : dashboardRole); setUnitId(selectedUnitId ? String(selectedUnitId) : ""); setAudienceId(selectedAudienceId ? String(selectedAudienceId) : ""); setShowGenerator(true); }}><Plus className="h-4 w-4" /> Generate report</Button></div>
    {refreshing && visibleReports.length > 0 ? <span role="status" className="text-xs text-muted-foreground">Updating reports…</span> : null}
    {currentScope && listError && visibleReports.length > 0 ? <p role="status" className="mt-3 text-xs text-amber-700 dark:text-amber-300">Could not refresh reports. Showing the last loaded results. {listError}</p> : null}
    {downloadingReportId !== null ? <p role="status" className="mt-3 text-sm text-primary">Downloading report…</p> : null}
    {downloadError ? <p role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-300">{downloadError}</p> : null}
    <TableFilterBar darkMode={darkMode} searchPlaceholder="Search reports..." searchValue={query} onSearchChange={(value) => { setQuery(value); setPage(1); }} segments={[]} activeSegment="" onSegmentChange={() => undefined} selects={[{ label: "Type", value: type, onChange: (value) => { setType(value); setPage(1); }, options: [{ label: "Type: All", value: "all" }, ...Object.entries(typeLabels).map(([value, label]) => ({ label, value }))], className: "w-full sm:w-44" }, { label: "Status", value: status, onChange: (value) => { setStatus(value); setPage(1); }, options: [{ label: "Status: All", value: "all" }, ...["ready", "expired", "failed", "generating"].map((value) => ({ label: `Status: ${value}`, value }))], className: "w-full sm:w-40" }, { label: "Range", value: range, onChange: (value) => { setRange(value); setPage(1); }, options: [{ label: "Range: Last 7 Days", value: "7" }, { label: "Range: Last 30 Days", value: "30" }, { label: "Range: Last 90 Days", value: "90" }], className: "w-full sm:w-48" }]} />
    <DataTablePanel darkMode={darkMode} className="mt-4">
      <DataTable darkMode={darkMode} minWidthClassName="min-w-[970px]"><thead><tr><th>Report name</th><th>Type</th><th>Scope</th><th>Date range</th><th>Generated by</th><th>Status</th><th>Generated on</th><th className="text-right">Actions</th></tr></thead><tbody>{visibleReports.map((report) => <tr key={report.report_id}><td className="font-semibold"><span className="mr-3 inline-flex h-3 w-3 rounded-full bg-primary" />{report.name}</td><td className="text-slate-500 dark:text-slate-400">{typeLabels[report.report_type]}</td><td className="text-slate-500 dark:text-slate-400">{scopeLabels[report.scope]}</td><td className="text-slate-500 dark:text-slate-400">{String(report.filters?.start_date ?? report.filters?.date_range ?? "—")}</td><td className="font-medium">{report.generated_by_username || "You"}</td><td><ReportStatusPill status={report.status} /></td><td className="text-xs text-muted-foreground">{formatDate(report.completed_at ?? report.created_at)}{report.status === "failed" && report.safe_failure_message ? <p className="mt-1 text-xs text-rose-600 dark:text-rose-300">{report.safe_failure_message}</p> : null}</td><td className="text-right"><ActionMenu label={`Actions for ${report.name}`} items={report.status === "ready" ? [{ label: downloadingReportId === report.report_id ? "Downloading…" : "Download report", disabled: downloadingReportId !== null, onSelect: () => { void download(report); } }] : report.status === "expired" ? [{ label: "Request fresh copy", disabled: retryingReportId !== null, onSelect: () => { void requestFreshCopy(report); } }] : []} /></td></tr>)}</tbody></DataTable>
      {!scopeReady ? <div className="px-5 py-12 text-center text-sm text-muted-foreground">Select an accessible {dashboardRole === "audience" ? "audience" : "unit"} to view reports.</div> : (loading || !currentScope) && visibleReports.length === 0 ? <div className="px-5 py-12 text-center text-sm text-slate-500">Loading reports…</div> : listError && visibleReports.length === 0 ? <div role="alert" className="flex flex-col items-center gap-3 px-5 py-12 text-center text-sm text-rose-700"><span>{listError}</span><Button variant="outline" onClick={() => void loadReports()}>Try again</Button></div> : visibleReports.length === 0 ? <div className="flex flex-col items-center px-6 py-18 text-center"><div className={cn("flex h-20 w-20 items-center justify-center rounded-full", darkMode ? "bg-slate-800 text-slate-400" : "bg-slate-100 text-slate-500")}><FileText className="h-10 w-10" /></div><h3 className="mt-5 text-xl font-bold">{query || type !== "all" || status !== "all" ? "No reports match your filters" : "No reports yet"}</h3><p className="mt-2 max-w-md text-sm text-slate-500">{query || type !== "all" || status !== "all" ? "Try adjusting your search or filters to find a report." : "Generated reports will appear here."}</p>{query || type !== "all" || status !== "all" || range !== "30" ? <button type="button" onClick={() => { setQuery(""); setType("all"); setStatus("all"); setRange("30"); setPage(1); }} className="mt-5 text-sm font-semibold text-primary">Clear all filters</button> : null}</div> : null}
      {visibleCount > 10 ? <TablePagination page={page} pageSize={10} total={visibleCount} onPageChange={setPage} /> : null}
    </DataTablePanel>
    <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">Download links are valid for 24 hours and can only be accessed by the admin who generated them.</p>
    {showGenerator ? <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true"><Card className={cn("w-full max-w-xl rounded-2xl border p-6 shadow-2xl", darkMode ? "border-slate-700 bg-slate-900" : "border-slate-200 bg-white")}><div className="flex items-start justify-between"><div><h2 className="text-2xl font-bold tracking-[-0.03em]">Generate report</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Create a secure, downloadable report for your organization.</p></div><button type="button" onClick={() => setShowGenerator(false)} aria-label="Close generate report dialog" className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-5 w-5" /></button></div><div className="mt-6 grid gap-5 sm:grid-cols-2"><div><p className="text-sm font-semibold">Report type</p><CompactSelect value={reportType} onChange={(value) => setReportType(value as TenantReportType)} options={Object.entries(typeLabels).map(([value, label]) => ({ label, value }))} className="mt-2 w-full" buttonClassName="min-h-12 rounded-xl border px-4 text-sm font-medium shadow-none" darkMode={darkMode} ariaLabel="Report type" /></div><div><p className="text-sm font-semibold">Scope</p><CompactSelect value={scope} onChange={(value) => setScope(value as typeof scope)} options={[...(accessRole === "super" ? [{ label: "Organization-Wide", value: "organization" }] : []), ...(accessRole !== "audience" ? [{ label: "Unit Restricted", value: "unit" }] : []), { label: "Audience Restricted", value: "audience" }]} className="mt-2 w-full" buttonClassName="min-h-12 rounded-xl border px-4 text-sm font-medium shadow-none" darkMode={darkMode} ariaLabel="Report scope" /></div></div>{scope === "unit" ? <div className="mt-5"><p className="text-sm font-semibold">Unit</p><CompactSelect value={unitId} onChange={setUnitId} options={[{ label: "Select a unit", value: "" }, ...units.map((unit) => ({ label: unit.name, value: String(unit.unit_id) }))]} className="mt-2 w-full" buttonClassName="min-h-12 rounded-xl border px-4 text-sm font-medium shadow-none" darkMode={darkMode} ariaLabel="Report unit" /></div> : null}{scope === "audience" ? <div className="mt-5"><p className="text-sm font-semibold">Audience</p><CompactSelect value={audienceId} onChange={setAudienceId} options={[{ label: "Select an audience", value: "" }, ...audiences.map((audience) => ({ label: audience.name, value: String(audience.audience_id) }))]} className="mt-2 w-full" buttonClassName="min-h-12 rounded-xl border px-4 text-sm font-medium shadow-none" darkMode={darkMode} ariaLabel="Report audience" /></div> : null}<div className="mt-5 grid gap-5 sm:grid-cols-2"><div><p className="text-sm font-semibold">Start date <span className="font-normal text-slate-400">(optional)</span></p><Input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className="mt-2" /></div><div><p className="text-sm font-semibold">End date <span className="font-normal text-slate-400">(optional)</span></p><Input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className="mt-2" /></div></div><div className="mt-5 rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600 dark:bg-slate-800 dark:text-slate-300">The report is generated asynchronously. Its secure link expires after 24 hours. Your role determines which scopes are available.</div><div className="mt-6 flex justify-end gap-3"><Button variant="outline" className="min-h-11 rounded-xl px-4 py-2 text-sm" onClick={() => setShowGenerator(false)}>Cancel</Button><Button loading={requesting} className="min-h-11 rounded-xl px-4 py-2 text-sm" onClick={() => void generateReport()}><FileText className="h-4 w-4" /> Generate report</Button></div></Card></div> : null}
    {toast ? <DashboardToast title={toastTone === "error" ? "Report unavailable" : "Report requested"} description={toast} tone={toastTone} onClose={() => setToast(null)} /> : null}
  </section>;
}
