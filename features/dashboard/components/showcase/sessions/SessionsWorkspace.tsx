"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Eye,
  Flag,
  LoaderCircle,
  Plus,
  RefreshCw,
  SearchX,
  UsersRound,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { DataTablePanel } from "@/components/ui/DataTablePanel";
import { TablePagination } from "@/components/ui/TablePagination";
import { Select } from "@/components/ui/Select";
import {
  createTenantAttendanceSession,
  getTenantAttendanceOverview,
  getTenantAttendanceSessions,
  getTenantAttendanceSession,
  type TenantAttendanceOverview,
  type TenantAttendanceSession,
  type TenantAttendanceStatus,
} from "@/features/dashboard/api/tenant-attendance";
import { getTenantUnits, type TenantUnitListItem } from "@/features/dashboard/api/tenant-units";
import { getTenantAudiences } from "@/features/dashboard/api/tenant-audiences";
import { readTenantLoginContext } from "@/lib/auth/tenant-session";
import { cn } from "@/utils";

import { TableFilterBar } from "../units/shared";
import { UnitsPageHeader } from "../units/sections/UnitsPageHeader";
import type { RoleKey } from "../types";
import { AudienceSessionsWorkspace } from "./AudienceSessionsWorkspace";

const PAGE_SIZE = 10;
type OversightSnapshot = { sessions: TenantAttendanceSession[]; overview: TenantAttendanceOverview | null; total: number };
const oversightCache = new Map<string, OversightSnapshot>();
const statusOptions: Array<{ label: string; value: TenantAttendanceStatus | "all" }> = [
  { label: "All statuses", value: "all" },
  { label: "Active", value: "active" },
  { label: "Scheduled", value: "scheduled" },
  { label: "Completed", value: "completed" },
  { label: "Locked", value: "locked" },
  { label: "Draft", value: "draft" },
  { label: "Archived", value: "archived" },
  { label: "Cancelled", value: "cancelled" },
];

function formatSessionDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { date: "-", time: "-" };
  return {
    date: new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(date),
    time: new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(date),
  };
}

function dateRange(value: string) {
  if (value === "all") return {};
  const days = Number(value);
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - days);
  return {
    date_from: start.toISOString().slice(0, 10),
    date_to: end.toISOString().slice(0, 10),
  };
}

function StatusPill({ status }: { status: TenantAttendanceStatus }) {
  const styles: Record<TenantAttendanceStatus, string> = {
    active: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
    completed: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    locked: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
    archived: "bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300",
    draft: "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300",
    scheduled: "bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300",
    cancelled: "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300",
  };
  return <span className={cn("inline-flex rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide", styles[status])}>{status}</span>;
}

function MetricCard({ label, value, icon: Icon, tone = "primary" }: {
  label: string;
  value: string;
  icon: typeof CalendarClock;
  tone?: "primary" | "success" | "warning";
}) {
  const iconTone = tone === "success" ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50" : tone === "warning" ? "bg-amber-50 text-amber-600 dark:bg-amber-950/50" : "bg-teal-50 text-primary dark:bg-teal-950/50";
  return <Card className="rounded-2xl border-border bg-card p-5 shadow-none">
    <div className="flex items-center justify-between gap-3"><span className="text-sm font-medium text-muted-foreground">{label}</span><span className={cn("grid h-10 w-10 place-items-center rounded-xl", iconTone)}><Icon className="h-5 w-5" /></span></div>
    <div className="mt-3 text-3xl font-semibold tracking-tight">{value}</div>
  </Card>;
}

function EmptySessions({ filtered, darkMode, onClear }: { filtered: boolean; darkMode: boolean; onClear: () => void }) {
  const Icon = filtered ? SearchX : CalendarDays;
  return <div className="flex min-h-96 flex-col items-center justify-center px-6 py-14 text-center">
    <div className={cn("grid h-20 w-20 place-items-center rounded-3xl", darkMode ? "bg-slate-800 text-[#67d6cf]" : "bg-[#e6f8f5] text-primary")}><Icon className="h-9 w-9" /></div>
    <h2 className="mt-6 text-2xl font-semibold tracking-[-0.03em]">{filtered ? "No sessions match your filters" : "No sessions yet"}</h2>
    <p className="mt-2 max-w-lg text-sm leading-6 text-slate-500 dark:text-slate-400">{filtered ? "Try a different search, audience, status, flag, or date range." : "Sessions created by Audience Admins will appear here for everyone with access to that scope."}</p>
    {filtered ? <Button variant="outline" size="dashboard" className="mt-6" onClick={onClear}>Clear all filters</Button> : null}
  </div>;
}

function SessionDetails({ session, darkMode, onClose, onViewAttendance }: { session: TenantAttendanceSession; darkMode: boolean; onClose: () => void; onViewAttendance: () => void }) {
  const scheduled = formatSessionDate(session.scheduled_start_at);
  const drawerRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key !== "Tab" || !drawerRef.current) return;
      const focusable = Array.from(drawerRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled])'));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => { document.removeEventListener("keydown", handleKeyDown); previouslyFocused?.focus(); };
  }, [onClose]);
  return <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm" onMouseDown={onClose}>
    <aside ref={drawerRef} role="dialog" aria-modal="true" aria-labelledby="session-details-title" className={cn("ml-auto h-full w-full max-w-xl overflow-y-auto border-l p-6 shadow-2xl", darkMode ? "border-slate-800 bg-slate-950 text-white" : "border-slate-200 bg-white text-slate-900")} onMouseDown={(event) => event.stopPropagation()}>
      <div className="flex items-start justify-between gap-4"><div><div className="text-xs font-bold uppercase tracking-[0.14em] text-primary">Session details</div><h2 id="session-details-title" className="mt-2 text-2xl font-semibold">{session.name}</h2></div><button ref={closeRef} type="button" onClick={onClose} aria-label="Close session details" className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 dark:bg-slate-800"><X className="h-5 w-5" /></button></div>
      <div className="mt-6"><StatusPill status={session.status} /></div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {[['Unit', session.unit.name], ['Audience', session.audience.name], ['Date', scheduled.date], ['Time', scheduled.time], ['Attendance', `${session.present}/${session.eligible}`], ['Late allowance', `${session.late_allowance_minutes} minutes`]].map(([label, value]) => <div key={label} className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800"><div className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</div><div className="mt-1 font-semibold">{value}</div></div>)}
      </div>
      <div className="mt-6 rounded-2xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-slate-900 dark:text-slate-300">Created by {session.created_by.display_name}. {session.flags ? `${session.flags} attendance record${session.flags === 1 ? " is" : "s are"} flagged for review.` : "No attendance records are currently flagged."}</div>
      {session.actions.view_attendance ? <Button size="dashboard" className="mt-6 w-full" onClick={onViewAttendance}><Eye className="h-4 w-4" />View attendance records</Button> : null}
    </aside>
  </div>;
}

function CreateSessionDialog({ darkMode, audiences, saving, error, onClose, onSubmit }: {
  darkMode: boolean;
  audiences: Array<{ id: number; name: string }>;
  saving: boolean;
  error: string;
  onClose: () => void;
  onSubmit: (payload: { name: string; audienceId: number; start: string; end: string; lateAllowance: number }) => void;
}) {
  const [name, setName] = useState("");
  const [audienceId, setAudienceId] = useState(String(audiences[0]?.id ?? ""));
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [lateAllowance, setLateAllowance] = useState("15");
  const inputClass = "mt-1.5 h-11 w-full rounded-xl border border-border bg-card px-4 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/30";
  const valid = name.trim() && audienceId && start && end && new Date(end) > new Date(start);
  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm" onMouseDown={onClose}>
    <Card className={cn("w-full max-w-2xl rounded-3xl border p-6", darkMode ? "border-slate-700 bg-slate-950 text-white" : "border-slate-200 bg-white")} onMouseDown={(event) => event.stopPropagation()}>
      <div className="flex items-start justify-between gap-4"><div><h2 className="text-2xl font-semibold">Create session</h2><p className="mt-1 text-sm text-muted-foreground">Schedule attendance for one of your assigned audiences.</p></div><button type="button" onClick={onClose} aria-label="Close create session" className="grid h-11 w-11 place-items-center rounded-xl bg-muted text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><X className="h-5 w-5" /></button></div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="sm:col-span-2"><span className="text-sm font-semibold">Session name</span><input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="e.g. CSC 401 - Week 6 Lecture" /></label>
        <label className="sm:col-span-2"><span className="text-sm font-semibold">Audience</span><Select value={audienceId} onChange={setAudienceId} options={audiences.map((audience) => ({ label: audience.name, value: String(audience.id) }))} placeholder="Select an audience" className="mt-1.5" variant="dashboard" aria-label="Audience" /></label>
        <label><span className="text-sm font-semibold">Starts</span><input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} className={inputClass} /></label>
        <label><span className="text-sm font-semibold">Ends</span><input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} className={inputClass} /></label>
        <label><span className="text-sm font-semibold">Late allowance (minutes)</span><input type="number" min="0" max="120" value={lateAllowance} onChange={(e) => setLateAllowance(e.target.value)} className={inputClass} /></label>
      </div>
      {error ? <p className="mt-4 text-sm text-rose-600 dark:text-rose-300">{error}</p> : null}
      <div className="mt-6 flex flex-wrap justify-end gap-3"><Button size="dashboard" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button size="dashboard" disabled={!valid || saving} onClick={() => onSubmit({ name: name.trim(), audienceId: Number(audienceId), start, end, lateAllowance: Number(lateAllowance) || 0 })}>{saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}{saving ? "Creating..." : "Create session"}</Button></div>
    </Card>
  </div>;
}

function SessionsOversightWorkspace({ darkMode, accessRole, role, selectedUnitId }: { darkMode: boolean; accessRole: RoleKey; role: RoleKey; selectedUnitId?: number }) {
  const router = useRouter();
  const requestedSessionId = useSearchParams().get("sessionId");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [unitId, setUnitId] = useState("all");
  const [audienceId, setAudienceId] = useState("all");
  const [status, setStatus] = useState("all");
  const [flags, setFlags] = useState("all");
  const [range, setRange] = useState("30");
  const [page, setPage] = useState(1);
  const [sessions, setSessions] = useState<TenantAttendanceSession[]>([]);
  const [overview, setOverview] = useState<TenantAttendanceOverview | null>(null);
  const [units, setUnits] = useState<TenantUnitListItem[]>([]);
  const [audiences, setAudiences] = useState<Array<{ id: number; name: string; unitId: number }>>([]);
  const [total, setTotal] = useState(0);
  const [visibleKey, setVisibleKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [deepLinkError, setDeepLinkError] = useState("");
  const [selected, setSelected] = useState<TenantAttendanceSession | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const latestRequest = useRef(0);
  const closeSessionDetails = useCallback(() => {
    setSelected(null);
    if (requestedSessionId) router.replace(`/dashboard/sessions?view=${role}`);
  }, [requestedSessionId, role, router]);

  useEffect(() => {
    if (!requestedSessionId) return;
    let active = true;
    queueMicrotask(() => { if (active) setDeepLinkError(""); });
    void getTenantAttendanceSession(requestedSessionId).then((result) => {
      if (!active) return;
      if (!result.success || (role === "unit" && result.data.unit.id !== selectedUnitId)) {
        setDeepLinkError(result.success ? "This session is outside the selected unit." : result.message);
        return;
      }
      setSelected(result.data);
    });
    return () => { active = false; };
  }, [requestedSessionId, role, selectedUnitId]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    const context = readTenantLoginContext();
    const organizationId = context?.organizationId;
    if (!organizationId || (role === "unit" && !selectedUnitId)) return () => { active = false; };
    void Promise.all([role === "super" ? getTenantUnits({ page: 1 }) : Promise.resolve(null), getTenantAudiences({ page: 1, page_size: 250, unit_id: role === "unit" ? selectedUnitId : undefined })]).then(([unitResult, audienceResult]) => {
      if (!active) return;
      const visibleAudiences = audienceResult.success ? audienceResult.data.results.filter((audience) => role === "unit" ? audience.unit === selectedUnitId : accessRole === "super" || (accessRole === "unit" ? (context.unitScope ?? []).includes(audience.unit) : (context.audienceScope ?? []).includes(audience.audience_id))) : [];
      if (unitResult?.success) setUnits(unitResult.data.data.filter((unit) => accessRole === "super" || (context.unitScope ?? []).includes(unit.unit_id) || visibleAudiences.some((audience) => audience.unit === unit.unit_id)));
      setAudiences(visibleAudiences.map((audience) => ({ id: audience.audience_id, name: audience.name, unitId: audience.unit })));
    });
    return () => { active = false; };
  }, [accessRole, role, selectedUnitId]);

  const filters = useMemo(() => ({
    ...(debouncedQuery ? { search: debouncedQuery } : {}),
    ...(role === "unit" ? { unit_id: selectedUnitId } : unitId !== "all" ? { unit_id: Number(unitId) } : {}),
    ...(audienceId !== "all" ? { audience_id: Number(audienceId) } : {}),
    ...(status !== "all" ? { status: status as TenantAttendanceStatus } : {}),
    flag_state: flags as "all" | "flagged" | "clear",
    ...dateRange(range),
  }), [audienceId, debouncedQuery, flags, range, status, unitId, role, selectedUnitId]);
  const requestKey = useMemo(() => JSON.stringify({ accessRole, role, selectedUnitId, filters, page }), [accessRole, role, selectedUnitId, filters, page]);
  const currentSnapshot = visibleKey === requestKey;
  const displayedSessions = currentSnapshot ? sessions : [];
  const displayedOverview = currentSnapshot ? overview : null;
  const displayedTotal = currentSnapshot ? total : 0;

  const loadSessions = useCallback(async () => {
    const requestId = ++latestRequest.current;
    const context = readTenantLoginContext();
    const cacheKey = `${context?.organizationId ?? "unknown"}:${context?.userId ?? "unknown"}:${requestKey}`;
    const cached = oversightCache.get(cacheKey);
    setVisibleKey(requestKey);
    setSessions(cached?.sessions ?? []);
    setTotal(cached?.total ?? 0);
    setOverview(cached?.overview ?? null);
    setLoading(!cached);
    setRefreshing(Boolean(cached));
    setError("");
    if (role === "unit" && !selectedUnitId) { setLoading(false); setRefreshing(false); return; }
    const [listResult, overviewResult] = await Promise.all([
      getTenantAttendanceSessions({ ...filters, page, page_size: PAGE_SIZE }),
      getTenantAttendanceOverview(filters),
    ]);
    if (requestId !== latestRequest.current) return;
    if (listResult.success) {
      setSessions(listResult.data.results);
      setTotal(listResult.data.count);
      const nextOverview = overviewResult.success ? overviewResult.data : cached?.overview ?? null;
      setOverview(nextOverview);
      oversightCache.set(cacheKey, { sessions: listResult.data.results, total: listResult.data.count, overview: nextOverview });
    } else {
      setError(listResult.message);
    }
    setLoading(false);
    setRefreshing(false);
  }, [filters, page, role, selectedUnitId, requestKey]);

  // This effect is the route-level synchronization point for server-backed session data.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void loadSessions(); }, [loadSessions]);

  const audienceOptions = useMemo(() => [{ label: "All audiences", value: "all" }, ...audiences.filter((audience) => role === "unit" ? audience.unitId === selectedUnitId : unitId === "all" || audience.unitId === Number(unitId)).map((audience) => ({ label: audience.name, value: String(audience.id) }))], [audiences, unitId, role, selectedUnitId]);
  const unitOptions = useMemo(() => [{ label: "All units", value: "all" }, ...units.map((unit) => ({ label: unit.name, value: String(unit.unit_id) }))], [units]);
  const filtersActive = Boolean(query.trim() || unitId !== "all" || audienceId !== "all" || status !== "all" || flags !== "all" || range !== "all");
  const clearFilters = () => { setQuery(""); setDebouncedQuery(""); setUnitId("all"); setAudienceId("all"); setStatus("all"); setFlags("all"); setRange("all"); setPage(1); };

  async function handleCreate(values: { name: string; audienceId: number; start: string; end: string; lateAllowance: number }) {
    setCreating(true);
    setCreateError("");
    const result = await createTenantAttendanceSession({ audience_id: values.audienceId, name: values.name, scheduled_date: values.start.slice(0, 10), scheduled_start_at: new Date(values.start).toISOString(), scheduled_end_at: new Date(values.end).toISOString(), late_allowance_minutes: values.lateAllowance, eligibility_rule: { type: "audience_members" }, qr_refresh_interval_seconds: 30 });
    setCreating(false);
    if (!result.success) { setCreateError(result.message); return; }
    setCreateOpen(false);
    setPage(1);
    await loadSessions();
  }

  return <section className="pb-10">
    <UnitsPageHeader darkMode={darkMode} title="Sessions" description="Monitor attendance sessions across your assigned scope" actionSlot={accessRole === "audience" ? <Button onClick={() => { setCreateError(""); setCreateOpen(true); }} disabled={audiences.length === 0} className="rounded-xl"><Plus className="h-4 w-4" />Create session</Button> : null} />
    {deepLinkError ? <p role="alert" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">{deepLinkError}</p> : null}
    <div className={cn("mt-2 flex items-start gap-3 rounded-2xl border px-5 py-4 text-sm", darkMode ? "border-slate-800 bg-slate-900 text-slate-300" : "border-[#dbeae7] bg-[#f1faf8] text-slate-700")}><AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-primary" /><p>{accessRole === "audience" ? "Create and manage sessions only for audiences assigned to you." : <>Sessions are created by <strong>Audience Admins</strong>. This screen provides oversight within your assigned scope.</>}</p></div>

    <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard label="Total sessions" value={displayedOverview ? displayedOverview.total_sessions.toLocaleString() : "-"} icon={CalendarClock} />
      <MetricCard label="Active sessions" value={displayedOverview ? displayedOverview.active_sessions.toLocaleString() : "-"} icon={CheckCircle2} tone="success" />
      <MetricCard label="Flagged records" value={displayedOverview ? displayedOverview.flagged_attendance_records.toLocaleString() : "-"} icon={Flag} tone="warning" />
      <MetricCard label="Average attendance" value={displayedOverview ? `${Math.round(displayedOverview.average_attendance_rate)}%` : "-"} icon={UsersRound} />
    </div>

    <div className="mt-6 flex items-center justify-end gap-3">{refreshing && currentSnapshot ? <span role="status" className="text-xs text-muted-foreground">Updating sessions…</span> : null}<Button size="dashboard" variant="outline" onClick={() => void loadSessions()} disabled={loading || refreshing}><RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />Refresh</Button></div>
    <TableFilterBar darkMode={darkMode} searchPlaceholder="Search by session, unit, or audience" searchValue={query} onSearchChange={(value) => { setQuery(value); setPage(1); }} selects={[
      ...(role === "super" ? [{ label: "Unit", value: unitId, onChange: (value: string) => { setUnitId(value); setAudienceId("all"); setPage(1); }, options: unitOptions, className: "min-w-36" }] : []),
      { label: "Audience", value: audienceId, onChange: (value) => { setAudienceId(value); setPage(1); }, options: audienceOptions, className: "min-w-40" },
      { label: "Status", value: status, onChange: (value) => { setStatus(value); setPage(1); }, options: statusOptions, className: "min-w-36" },
      { label: "Flags", value: flags, onChange: (value) => { setFlags(value); setPage(1); }, options: [{ label: "All flags", value: "all" }, { label: "Flagged only", value: "flagged" }, { label: "No flags", value: "clear" }], className: "min-w-32" },
      { label: "Date range", value: range, onChange: (value) => { setRange(value); setPage(1); }, options: [{ label: "All time", value: "all" }, { label: "Last 7 days", value: "7" }, { label: "Last 30 days", value: "30" }, { label: "Last 90 days", value: "90" }], className: "min-w-38" },
    ]} segments={[]} activeSegment="" onSegmentChange={() => undefined} />

    <DataTablePanel darkMode={darkMode} className="mt-3">
      {error && displayedSessions.length > 0 ? <p role="status" className="border-b border-border px-5 py-3 text-sm text-amber-700 dark:text-amber-300">Could not refresh sessions. Showing the last loaded results. {error}</p> : null}
      {error && displayedSessions.length === 0 ? <div className="flex min-h-80 flex-col items-center justify-center px-6 text-center"><AlertCircle className="h-9 w-9 text-rose-500" /><h2 className="mt-4 text-lg font-semibold">Sessions could not be loaded</h2><p className="mt-2 max-w-lg text-sm text-slate-500">{error}</p><Button className="mt-5" onClick={() => void loadSessions()}>Try again</Button></div> : (loading || !currentSnapshot) && displayedSessions.length === 0 ? <div className="flex min-h-80 flex-col items-center justify-center gap-3 text-sm text-slate-500"><LoaderCircle className="h-7 w-7 animate-spin text-primary" />Loading sessions...</div> : displayedSessions.length === 0 ? <EmptySessions filtered={Boolean(displayedOverview?.total_sessions) && filtersActive} darkMode={darkMode} onClear={clearFilters} /> : <>
        <DataTable darkMode={darkMode} minWidthClassName="min-w-[980px]"><thead><tr><th>Session</th><th>Scope</th><th>Date & time</th><th>Attendance</th><th>Status</th><th>Flags</th><th className="text-right">Details</th></tr></thead><tbody>{displayedSessions.map((session) => { const scheduled = formatSessionDate(session.scheduled_start_at); const progress = session.eligible ? Math.min(100, Math.round(session.present / session.eligible * 100)) : 0; return <tr key={session.id}><td><div className="font-semibold">{session.name}</div><div className="mt-1 text-xs text-slate-400">Created by {session.created_by.display_name}</div></td><td><div className="font-medium">{session.audience.name}</div><div className="mt-1 text-xs text-slate-400">{session.unit.name}</div></td><td className="text-slate-500 dark:text-slate-400">{scheduled.date}<br /><span className="text-xs">{scheduled.time}</span></td><td className="min-w-40"><div className="text-sm text-slate-500">{session.present}/{session.eligible}</div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"><div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} /></div></td><td><StatusPill status={session.status} /></td><td>{session.flags ? <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">{session.flags} flagged</span> : <span className="text-slate-400">-</span>}</td><td className="text-right"><button type="button" onClick={() => setSelected(session)} aria-label={`View ${session.name}`} className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-primary dark:hover:bg-slate-800"><Eye className="h-4 w-4" /></button></td></tr>; })}</tbody></DataTable>
        <TablePagination page={page} pageSize={PAGE_SIZE} total={displayedTotal} onPageChange={setPage} />
      </>}
    </DataTablePanel>
    {selected && (role !== "unit" || selected.unit.id === selectedUnitId) && (!requestedSessionId || selected.id === requestedSessionId) ? <SessionDetails session={selected} darkMode={darkMode} onClose={closeSessionDetails} onViewAttendance={() => router.push(`/dashboard/attendance?view=${accessRole}&sessionId=${encodeURIComponent(selected.id)}`)} /> : null}
    {createOpen ? <CreateSessionDialog darkMode={darkMode} audiences={audiences} saving={creating} error={createError} onClose={() => { if (!creating) setCreateOpen(false); }} onSubmit={(values) => void handleCreate(values)} /> : null}
  </section>;
}

export function SessionsWorkspace({
  darkMode,
  role,
  accessRole,
  selectedUnitId,
  allowedAudienceIds,
  selectedAudienceId,
}: {
  darkMode: boolean;
  role: RoleKey;
  accessRole: RoleKey;
  selectedUnitId?: number;
  allowedAudienceIds: number[];
  selectedAudienceId?: number;
}) {
  if (role === "audience") {
    return <AudienceSessionsWorkspace darkMode={darkMode} allowedAudienceIds={allowedAudienceIds} selectedAudienceId={selectedAudienceId} />;
  }

  return <SessionsOversightWorkspace darkMode={darkMode} accessRole={accessRole} role={role} selectedUnitId={selectedUnitId} />;
}
