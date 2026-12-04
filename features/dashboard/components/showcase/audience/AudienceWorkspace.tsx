"use client";

import { DataTable } from "@/components/ui/DataTable";
import { DataTablePanel } from "@/components/ui/DataTablePanel";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { SearchField } from "@/components/ui/SearchField";
import { Button } from "@/components/ui/Button";
import { TablePagination } from "@/components/ui/TablePagination";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Archive,
  Building2,
  Check,
  CircleAlert,
  LayoutGrid,
  List,
  LoaderCircle,
  Plus,
  RefreshCw,
  Search,
  Users,
  X,
} from "lucide-react";

import { Card } from "@/components/ui/Card";
import { DashboardToast, type DashboardToastTone } from "@/components/ui/DashboardToast";
import { Select } from "@/components/ui/Select";
import {
  addTenantAudienceAdmins,
  addTenantAudienceMembers,
  archiveTenantAudience,
  createTenantAudience,
  getTenantAudienceAdmins,
  getTenantAudienceEligibleUsers,
  getTenantAudienceMembers,
  getTenantAudiences,
  updateTenantAudience,
  type TenantAudience,
} from "@/features/dashboard/api/tenant-audiences";
import { getTenantUnits } from "@/features/dashboard/api/tenant-units";
import { getUnitAdminDashboard } from "@/features/dashboard/api/unit-admin-dashboard";
import { type TenantUserListItem } from "@/features/dashboard/api/tenant-users";
import { readTenantLoginContext } from "@/lib/auth/tenant-session";
import { cn } from "@/utils";
import { AudienceDetailDrawer } from "./AudienceDetailDrawer";

type AudienceWorkspaceProps = {
  darkMode: boolean;
  role?: "super" | "unit" | "audience";
  accessRole?: "super" | "unit" | "audience";
  allowedUnitIds?: number[];
  allowedAudienceIds?: number[];
  selectedUnitId?: number;
  selectedAudienceId?: number;
};
type AudienceStatus = "Active" | "Inactive" | "Archived";
type WorkspaceAudience = TenantAudience;
type AudienceUnitOption = { unit_id: number; name: string };
const audienceListCache = new Map<string, { audiences: WorkspaceAudience[]; units: AudienceUnitOption[] }>();
type ToastState = { tone: DashboardToastTone; title: string; description: string };
type AudienceFormValues = {
  name: string;
  audience_type: string;
  unit_id: string;
  description: string;
  expected_member_count: string;
  member_ids: number[];
  admin_user_id: string;
};

const defaultForm: AudienceFormValues = {
  name: "",
  audience_type: "class",
  unit_id: "",
  description: "",
  expected_member_count: "",
  member_ids: [],
  admin_user_id: "",
};
const audienceTypeChoices = [
  "class", "department", "team",
];

function audienceStatus(audience: WorkspaceAudience): AudienceStatus {
  if (audience.is_archived) return "Archived";
  return audience.is_active ? "Active" : "Inactive";
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

function StatusBadge({ audience }: { audience: WorkspaceAudience }) {
  const status = audienceStatus(audience);
  return (
    <span className={cn(
      "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold",
      status === "Active" ? "bg-emerald-50 text-emerald-700" :
        status === "Inactive" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600",
    )}>{status}</span>
  );
}

function UserMultiSelect({
  users,
  selectedIds,
  loading,
  darkMode,
  onChange,
}: {
  users: TenantUserListItem[];
  selectedIds: number[];
  loading: boolean;
  darkMode: boolean;
  onChange: (ids: number[]) => void;
}) {
  const [query, setQuery] = useState("");
  const filteredUsers = users.filter((user) => {
    const term = query.trim().toLowerCase();
    return !term || `${user.full_name} ${user.email ?? ""} ${user.matric_or_staff_id ?? ""}`.toLowerCase().includes(term);
  });

  return (
    <div className={cn("overflow-hidden rounded-xl border", darkMode ? "border-slate-700 bg-slate-800" : "border-slate-200 bg-white")}>
      <div className="flex items-center gap-2 border-b border-inherit px-3">
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name, email or ID"
          className="min-h-11 w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
        />
      </div>
      <div className="max-h-48 overflow-y-auto p-1.5">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin text-primary" />Loading users.</div>
        ) : filteredUsers.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">No eligible users were found in this unit.</div>
        ) : filteredUsers.map((user) => {
          const selected = selectedIds.includes(user.id);
          return (
            <button
              key={user.id}
              type="button"
              onClick={() => onChange(selected ? selectedIds.filter((id) => id !== user.id) : [...selectedIds, user.id])}
              className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition", darkMode ? "hover:bg-slate-700" : "hover:bg-slate-50")}
            >
              <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-md border", selected ? "border-primary bg-primary text-white" : darkMode ? "border-slate-600" : "border-slate-300")}>
                {selected ? <Check className="h-3.5 w-3.5" /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{user.full_name}</span>
                <span className="block truncate text-xs text-slate-500">{user.email || user.matric_or_staff_id || "No email or ID"}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AudienceModal({
  darkMode,
  units,
  audience,
  saving,
  canAssignAdmin,
  onClose,
  onSubmit,
}: {
  darkMode: boolean;
  units: AudienceUnitOption[];
  audience: WorkspaceAudience | null;
  saving: boolean;
  canAssignAdmin: boolean;
  onClose: () => void;
  onSubmit: (values: AudienceFormValues) => void;
}) {
  const [values, setValues] = useState<AudienceFormValues>(() => audience ? {
    name: audience.name,
    audience_type: audience.audience_type || "class",
    unit_id: String(audience.unit),
    description: audience.description ?? "",
    expected_member_count: audience.expected_member_count == null ? "" : String(audience.expected_member_count),
    member_ids: [],
    admin_user_id: "",
  } : { ...defaultForm, unit_id: units[0] ? String(units[0].unit_id) : "" });
  const [unitUsers, setUnitUsers] = useState<TenantUserListItem[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);

  useEffect(() => {
    if (audience || !values.unit_id) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setUsersLoading(true);
      void getTenantAudienceEligibleUsers(Number(values.unit_id), { status: "active", exclude_assigned: false, page: 1, page_size: 250 }).then((result) => {
        if (cancelled) return;
        setUnitUsers(result.success ? result.data.results : []);
        setUsersLoading(false);
      });
    }, 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [audience, values.unit_id]);

  const adminCandidates = unitUsers.filter((user) => user.role !== "super_admin" && user.role !== "unit_admin");

  const fieldClass = cn(
    "mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15",
    darkMode ? "border-slate-700 bg-slate-800 text-white" : "border-slate-200 bg-white text-slate-900",
  );

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4" onMouseDown={onClose}>
      <form
        onSubmit={(event) => { event.preventDefault(); onSubmit(values); }}
        onMouseDown={(event) => event.stopPropagation()}
        className={cn("max-h-[calc(100vh-2rem)] w-full max-w-xl overflow-y-auto rounded-3xl border p-6 shadow-2xl", darkMode ? "border-slate-700 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-900")}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">{audience ? "Edit audience" : "Create audience"}</h2>
            <p className="mt-1 text-sm text-slate-500">Set the audience details and the unit it belongs to.</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-5 w-5" /></button>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold sm:col-span-2">Audience name
            <input autoFocus required maxLength={150} value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} placeholder="e.g. Customer Support Team" className={fieldClass} />
          </label>
          <label className="text-sm font-semibold">Unit
            <Select
              value={values.unit_id}
              onChange={(unit_id) => { setUnitUsers([]); setValues({ ...values, unit_id, member_ids: [], admin_user_id: "" }); }}
              options={units.map((unit) => ({ label: unit.name, value: String(unit.unit_id) }))}
              placeholder="Select a unit"
              className="mt-1.5"
              buttonClassName="min-h-[42px] rounded-xl px-3.5 py-2.5 text-sm font-normal shadow-none"
              variant="compact"
              darkMode={darkMode}
              aria-label="Unit"
            />
          </label>
          <label className="text-sm font-semibold">Audience type
            <Select
              value={values.audience_type}
              onChange={(audience_type) => setValues({ ...values, audience_type })}
              options={[...new Set([...audienceTypeChoices, ...(audience && !audienceTypeChoices.includes(audience.audience_type) ? [audience.audience_type] : [])])].map((type) => ({ label: type.replaceAll("_", " "), value: type }))}
              className="mt-1.5"
              buttonClassName="min-h-[42px] rounded-xl px-3.5 py-2.5 text-sm font-normal shadow-none capitalize"
              variant="compact"
              darkMode={darkMode}
              aria-label="Audience type"
            />
          </label>
          <label className="text-sm font-semibold">Expected members <span className="font-normal text-slate-400">(optional)</span>
            <input type="number" min="0" value={values.expected_member_count} onChange={(event) => setValues({ ...values, expected_member_count: event.target.value })} placeholder="0" className={fieldClass} />
          </label>
          <label className="text-sm font-semibold sm:col-span-2">Description <span className="font-normal text-slate-400">(optional)</span>
            <textarea rows={3} maxLength={1000} value={values.description} onChange={(event) => setValues({ ...values, description: event.target.value })} placeholder="What is this audience for?" className={cn(fieldClass, "resize-y")} />
          </label>
          {!audience ? (
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between gap-3"><div><div className="text-sm font-semibold">Initial members <span className="font-normal text-slate-400">(optional)</span></div><p className="mt-1 text-xs text-slate-500">Select existing users from the chosen unit.</p></div><span className="text-xs font-semibold text-primary">{values.member_ids.length} selected</span></div>
              <div className="mt-3"><UserMultiSelect users={unitUsers} selectedIds={values.member_ids} loading={usersLoading} darkMode={darkMode} onChange={(member_ids) => setValues({ ...values, member_ids })} /></div>
            </div>
          ) : null}
          {!audience && canAssignAdmin ? (
            <label className="text-sm font-semibold sm:col-span-2">Audience admin <span className="font-normal text-slate-400">(optional)</span>
              <Select
                value={values.admin_user_id}
                onChange={(admin_user_id) => setValues({ ...values, admin_user_id })}
                options={adminCandidates.map((user) => ({ label: `${user.full_name}${user.email ? ` · ${user.email}` : ""}`, value: String(user.id) }))}
                placeholder={values.unit_id ? "Select an existing user" : "Select a unit first"}
                loading={usersLoading}
                disabled={!values.unit_id}
                emptyMessage="No eligible users in this unit"
                className="mt-1.5"
                buttonClassName="min-h-[42px] rounded-xl px-3.5 py-2.5 text-sm font-normal shadow-none"
                variant="compact"
                darkMode={darkMode}
                aria-label="Audience admin"
              />
              <span className="mt-1.5 block text-xs font-normal text-slate-500">Only active users in the selected unit can be assigned.</span>
            </label>
          ) : null}
        </div>

        <div className="mt-7 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">Cancel</button>
          <button type="submit" disabled={saving || units.length === 0} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60">
            {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {saving ? "Saving…" : audience ? "Save changes" : "Create audience"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function AudienceWorkspace({
  darkMode,
  role = "super",
  accessRole = "super",
  allowedUnitIds = [],
  allowedAudienceIds = [],
  selectedUnitId,
  selectedAudienceId,
}: AudienceWorkspaceProps) {
  const [organizationId] = useState<number | null>(() => readTenantLoginContext()?.organizationId ?? null);
  const [audiences, setAudiences] = useState<WorkspaceAudience[]>([]);
  const [units, setUnits] = useState<AudienceUnitOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [view, setView] = useState<"table" | "grid">("table");
  const [page, setPage] = useState(1);
  const [modalAudience, setModalAudience] = useState<WorkspaceAudience | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [busyAudienceId, setBusyAudienceId] = useState<number | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [selectedAudience, setSelectedAudience] = useState<WorkspaceAudience | null>(null);
  const requestedAudienceId = useSearchParams().get("audienceId");
  useEffect(() => {
    const id = Number(requestedAudienceId);
    if (!Number.isInteger(id) || id <= 0 || loading) return;
    const match = audiences.find((item) => item.audience_id === id);
    if (!match) return;
    const timer = window.setTimeout(() => setSelectedAudience(match), 0);
    return () => window.clearTimeout(timer);
  }, [requestedAudienceId, audiences, loading]);
  const [audienceUsers, setAudienceUsers] = useState<TenantUserListItem[]>([]);
  const [audienceAdmins, setAudienceAdmins] = useState<TenantUserListItem[]>([]);
  const [unitCandidates, setUnitCandidates] = useState<TenantUserListItem[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailBusy, setDetailBusy] = useState(false);
  const [detailError, setDetailError] = useState("");

  const loadWorkspace = useCallback(async () => {
    if (!organizationId) {
      setLoading(false);
      setError("Your organization could not be identified. Sign in again to manage audiences.");
      return;
    }
    const context = readTenantLoginContext();
    const cacheKey = JSON.stringify({ organizationId, userId: context?.userId, role, accessRole, selectedUnitId, selectedAudienceId, allowedUnitIds, allowedAudienceIds });
    const cached = audienceListCache.get(cacheKey);
    if (cached) { setAudiences(cached.audiences); setUnits(cached.units); setLoading(false); setRefreshing(true); }
    else { setLoading(true); setAudiences([]); setRefreshing(false); }
    setError("");
    if ((role === "unit" && (!selectedUnitId || !allowedUnitIds.includes(selectedUnitId))) ||
        (role === "audience" && (!selectedAudienceId || !allowedAudienceIds.includes(selectedAudienceId)))) {
      setAudiences([]); setLoading(false); setRefreshing(false);
      return;
    }
    const [audiencesResult, unitsResult] = await Promise.all([
      getTenantAudiences({ page: 1, page_size: 250, unit_id: role === "unit" ? selectedUnitId : undefined }),
      accessRole === "super" ? getTenantUnits({ page: 1 }) : accessRole === "unit" ? getUnitAdminDashboard() : Promise.resolve(null),
    ]);
    const visibleAudiences = audiencesResult.success
      ? audiencesResult.data.results.filter((audience) => {
          if (role === "unit") return audience.unit === selectedUnitId && allowedUnitIds.includes(audience.unit);
          if (role === "audience") return audience.audience_id === selectedAudienceId && allowedAudienceIds.includes(audience.audience_id);
          return accessRole === "super" || allowedUnitIds.includes(audience.unit);
        })
      : [];
    if (audiencesResult.success) setAudiences(visibleAudiences);
    else setError(audiencesResult.message);
    const permittedUnits: AudienceUnitOption[] = accessRole === "super" && unitsResult?.success && "data" in unitsResult.data
      ? unitsResult.data.data.map((unit) => ({ unit_id: unit.unit_id, name: unit.name }))
      : accessRole === "unit" && unitsResult?.success && "scope" in unitsResult.data
        ? unitsResult.data.scope.accessible_units.filter((unit) => allowedUnitIds.includes(unit.id)).map((unit) => ({ unit_id: unit.id, name: unit.name }))
        : visibleAudiences.map((audience) => ({ unit_id: audience.unit, name: audience.unit_name ?? `Unit ${audience.unit}` }));
    const visibleUnits = [...new Map(permittedUnits.map((unit) => [unit.unit_id, unit])).values()];
    setUnits(visibleUnits);
    if (audiencesResult.success) audienceListCache.set(cacheKey, { audiences: visibleAudiences, units: visibleUnits });
    setLoading(false);
    setRefreshing(false);
  }, [accessRole, role, selectedUnitId, selectedAudienceId, allowedAudienceIds, allowedUnitIds, organizationId]);

  useEffect(() => {
    if (!organizationId) return;
    const timer = window.setTimeout(() => void loadWorkspace(), 0);
    return () => window.clearTimeout(timer);
  }, [loadWorkspace, organizationId]);

  const unitNames = useMemo(() => new Map(units.map((unit) => [unit.unit_id, unit.name])), [units]);
  const audienceTypes = useMemo(() => [...new Set(audiences.map((audience) => audience.audience_type).filter(Boolean))].sort(), [audiences]);
  const filtered = useMemo(() => audiences.filter((audience) => {
    const term = query.trim().toLowerCase();
    const matchesQuery = !term || [audience.name, audience.description ?? "", unitNames.get(audience.unit) ?? ""].some((value) => value.toLowerCase().includes(term));
    const matchesStatus = statusFilter === "all" || audienceStatus(audience).toLowerCase() === statusFilter;
    const matchesType = typeFilter === "all" || audience.audience_type === typeFilter;
    return matchesQuery && matchesStatus && matchesType;
  }), [audiences, query, statusFilter, typeFilter, unitNames]);
  const pageSize = 10;
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const visibleAudiences = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const activeCount = audiences.filter((audience) => audience.is_active && !audience.is_archived).length;
  const archivedCount = audiences.filter((audience) => audience.is_archived).length;
  const expectedMembers = audiences.reduce((total, audience) => total + (audience.expected_member_count ?? 0), 0);

  async function saveAudience(values: AudienceFormValues) {
    if (!organizationId) return;
    if (accessRole === "audience" || (accessRole === "unit" && !allowedUnitIds.includes(Number(values.unit_id)))) {
      setToast({ tone: "error", title: "Access denied", description: "You cannot manage an audience outside your assigned scope." });
      return;
    }
    setSaving(true);
    const payload = {
      name: values.name.trim(),
      audience_type: values.audience_type,
      unit_id: Number(values.unit_id),
      description: values.description.trim() || null,
      expected_member_count: values.expected_member_count === "" ? null : Number(values.expected_member_count),
      ...(!modalAudience ? {
        initial_member_ids: values.member_ids,
        admin_user_ids: values.admin_user_id ? [Number(values.admin_user_id)] : [],
      } : {}),
    };
    const result = modalAudience
      ? await updateTenantAudience(modalAudience.audience_id, payload)
      : await createTenantAudience(payload);
    if (!result.success) {
      setSaving(false);
      setToast({ tone: "error", title: "Could not save audience", description: result.message });
      return;
    }
    setSaving(false);
    setModalAudience(undefined);
    setToast({ tone: "success", title: modalAudience ? "Audience updated" : "Audience created", description: `${result.data.name} and its access have been saved.` });
    await loadWorkspace();
  }

  const loadAudienceUsers = useCallback(async (audience: WorkspaceAudience) => {
    setDetailLoading(true);
    setDetailError("");
    const [membersResult, adminsResult, candidatesResult] = await Promise.all([
      getTenantAudienceMembers(audience.audience_id, { page: 1, page_size: 250 }),
      getTenantAudienceAdmins(audience.audience_id, { page: 1, page_size: 250 }),
      getTenantAudienceEligibleUsers(audience.unit, { audience_id: audience.audience_id, status: "active", exclude_assigned: false, page: 1, page_size: 250 }),
    ]);
    if (membersResult.success) setAudienceUsers(membersResult.data.results);
    else { setAudienceUsers([]); setDetailError(membersResult.message); }
    setAudienceAdmins(adminsResult.success ? adminsResult.data.results : []);
    setUnitCandidates(candidatesResult.success ? candidatesResult.data.results : []);
    setDetailLoading(false);
  }, []);

  function openAudience(audience: WorkspaceAudience) {
    setSelectedAudience(audience);
    setAudienceUsers([]);
    setAudienceAdmins([]);
    setUnitCandidates([]);
    void loadAudienceUsers(audience);
  }

  async function addAudienceMembers(userIds: number[]) {
    if (!selectedAudience || userIds.length === 0) return false;
    setDetailBusy(true);
    const result = await addTenantAudienceMembers(selectedAudience.audience_id, userIds);
    setDetailBusy(false);
    if (!result.success) { setToast({ tone: "error", title: "Could not add members", description: result.message }); return false; }
    setToast({ tone: "success", title: "Members assigned", description: `${userIds.length} existing user(s) were added to ${selectedAudience.name}.` });
    await loadAudienceUsers(selectedAudience);
    return true;
  }

  async function assignAudienceAdmin(userId: number) {
    if (!selectedAudience) return false;
    const user = unitCandidates.find((candidate) => candidate.id === userId);
    if (!user || user.unit?.id !== selectedAudience.unit) {
      setToast({ tone: "error", title: "Invalid user", description: "Select an existing user from this audience's unit." });
      return false;
    }
    setDetailBusy(true);
    const result = await addTenantAudienceAdmins(selectedAudience.audience_id, [userId]);
    setDetailBusy(false);
    if (!result.success) { setToast({ tone: "error", title: "Could not assign admin", description: result.message }); return false; }
    setToast({ tone: "success", title: "Admin assigned", description: `${user.full_name} can now manage ${selectedAudience.name}.` });
    await loadAudienceUsers(selectedAudience);
    return true;
  }

  async function archiveAudience(audience: WorkspaceAudience) {
    if (!organizationId || !window.confirm(`Archive “${audience.name}”?`)) return;
    const canManageAudience =
      accessRole === "super" ||
      (accessRole === "unit" && allowedUnitIds.includes(audience.unit)) ||
      (accessRole === "audience" && allowedAudienceIds.includes(audience.audience_id));
    if (!canManageAudience) {
      setToast({ tone: "error", title: "Access denied", description: "You cannot manage an audience outside your assigned scope." });
      return;
    }
    setBusyAudienceId(audience.audience_id);
    const result = await archiveTenantAudience(audience.audience_id);
    setBusyAudienceId(null);
    if (!result.success) {
      setToast({ tone: "error", title: "Could not archive audience", description: result.message });
      return;
    }
    setToast({ tone: "success", title: "Audience archived", description: `${audience.name} was archived.` });
    if (selectedAudience?.audience_id === audience.audience_id) setSelectedAudience(null);
    await loadWorkspace();
  }

  const muted = darkMode ? "text-slate-400" : "text-slate-500";
  const border = darkMode ? "border-slate-800" : "border-slate-200";
  const surface = darkMode ? "bg-slate-900 text-slate-100" : "bg-white text-slate-900";
  const scopeUnavailable = role === "unit"
    ? !selectedUnitId || !allowedUnitIds.includes(selectedUnitId)
    : role === "audience" && (!selectedAudienceId || !allowedAudienceIds.includes(selectedAudienceId));

  return (
    <section className="pb-10">
      <div className="flex flex-wrap items-start justify-between gap-4 py-5">
        <div>
          <p className={cn("mb-2 text-xs font-semibold uppercase tracking-[0.16em]", muted)}>{role === "super" ? "Organisation-wide" : "Workspace"} management</p>
          <h1 className={cn("text-3xl font-semibold tracking-[-0.04em] sm:text-4xl", darkMode ? "text-white" : "text-slate-950")}>Audiences</h1>
          <p className={cn("mt-2 max-w-2xl text-sm", muted)}>Create and manage the groups that organize your members across units.</p>
        </div>
        {accessRole !== "audience" ? (
          <Button size="dashboard" onClick={() => setModalAudience(null)} disabled={units.length === 0}>
            <Plus className="h-4 w-4" /> Create audience
          </Button>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total audiences", value: audiences.length, icon: Users },
          { label: "Active audiences", value: activeCount, icon: Check },
          { label: "Expected members", value: expectedMembers.toLocaleString(), icon: Building2 },
          { label: "Archived", value: archivedCount, icon: Archive },
        ].map(({ label, value, icon: Icon }) => (
          <Card key={label} className={cn("rounded-2xl border p-5", surface, border)}>
            <div className="flex items-center justify-between"><span className={cn("text-sm font-medium", muted)}>{label}</span><span className="grid h-9 w-9 place-items-center rounded-xl bg-teal-50 text-primary"><Icon className="h-4 w-4" /></span></div>
            <div className="mt-3 text-3xl font-semibold tracking-tight">{loading ? "—" : value}</div>
          </Card>
        ))}
      </div>

      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SearchField value={query} onChange={(value) => { setQuery(value); setPage(1); }} placeholder="Search audiences or units" className="min-w-0 flex-1 lg:max-w-sm" />
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={statusFilter}
              onChange={(value) => { setStatusFilter(value); setPage(1); }}
              options={[{ label: "All statuses", value: "all" }, { label: "Active", value: "active" }, { label: "Inactive", value: "inactive" }, { label: "Archived", value: "archived" }]}
              className="min-w-36"
              variant="dashboard"
              darkMode={darkMode}
              aria-label="Filter by status"
            />
            <Select
              value={typeFilter}
              onChange={(value) => { setTypeFilter(value); setPage(1); }}
              options={[{ label: "All types", value: "all" }, ...audienceTypes.map((type) => ({ label: type.replaceAll("_", " "), value: type }))]}
              className="min-w-36 max-w-44"
              variant="dashboard"
              darkMode={darkMode}
              aria-label="Filter by type"
            />
            <div className={cn("flex rounded-xl border p-1", border)}>
              <button onClick={() => setView("table")} aria-label="Table view" aria-pressed={view === "table"} className={cn("rounded-lg p-2", view === "table" ? "bg-teal-50 text-primary" : muted)}><List className="h-4 w-4" /></button>
              <button onClick={() => setView("grid")} aria-label="Grid view" aria-pressed={view === "grid"} className={cn("rounded-lg p-2", view === "grid" ? "bg-teal-50 text-primary" : muted)}><LayoutGrid className="h-4 w-4" /></button>
            </div>
            <button onClick={() => void loadWorkspace()} aria-label="Refresh audiences" className={cn("rounded-xl border p-2.5", border, muted)}><RefreshCw className="h-4 w-4" /></button>
          </div>
      </div>
      <DataTablePanel darkMode={darkMode} className="mt-4">
        {refreshing ? <span role="status" className="sr-only">Updating audiences</span> : null}
        {error && audiences.length > 0 ? <p role="status" className="border-b border-border px-5 py-2 text-xs text-amber-700 dark:text-amber-300">Could not refresh audiences. Showing the last loaded results. {error}</p> : null}

        {scopeUnavailable ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
            <h2 className="text-lg font-semibold">Select an accessible {role === "unit" ? "unit" : "audience"}</h2>
            <p className={cn("mt-2 max-w-md text-sm", muted)}>Choose a scope above to view its audiences.</p>
          </div>
        ) : loading ? (
          <DataTable darkMode={darkMode} minWidthClassName="min-w-[780px]" aria-busy="true"><thead><tr><th>Audience</th><th>Unit</th><th>Type</th><th>Expected members</th><th>Status</th><th>Created</th><th className="text-right">Actions</th></tr></thead><tbody>{Array.from({ length: 5 }, (_, row) => <tr key={row}>{Array.from({ length: 7 }, (_, column) => <td key={column}><span className="block h-4 w-24 animate-pulse rounded bg-muted" /></td>)}</tr>)}</tbody></DataTable>
        ) : error && audiences.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
            <CircleAlert className="h-8 w-8 text-rose-500" /><p className="mt-3 max-w-lg text-sm">{error}</p><button onClick={() => void loadWorkspace()} className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white">Try again</button>
          </div>
        ) : audiences.length === 0 ? (
          <div className="flex min-h-72 flex-col items-center justify-center px-6 py-12 text-center">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-teal-50 text-primary"><Users className="h-7 w-7" /></div>
            <h2 className="mt-5 text-lg font-semibold">No audiences yet</h2><p className={cn("mt-2 max-w-md text-sm", muted)}>Create your first audience to start organizing members across your units.</p>
            {accessRole !== "audience" ? (
              <Button size="dashboard" onClick={() => setModalAudience(null)} disabled={units.length === 0} className="mt-5"><Plus className="h-4 w-4" />Create audience</Button>
            ) : null}
          </div>
        ) : filtered.length === 0 ? (
          <div className={cn("flex min-h-56 flex-col items-center justify-center gap-2 px-6 text-center", muted)}><Search className="h-6 w-6" /><p className="text-sm">No audiences match these filters.</p><button onClick={() => { setQuery(""); setStatusFilter("all"); setTypeFilter("all"); }} className="text-sm font-semibold text-primary">Clear filters</button></div>
        ) : view === "table" ? (
          <>
          <DataTable darkMode={darkMode} minWidthClassName="min-w-[780px]">
              <thead><tr><th>Audience</th><th>Unit</th><th>Type</th><th>Expected members</th><th>Status</th><th>Created</th><th className="text-right">Actions</th></tr></thead>
              <tbody>{visibleAudiences.map((audience) => (
                <tr key={audience.audience_id} onClick={() => openAudience(audience)} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); openAudience(audience); } }} tabIndex={0} role="button" aria-label={`View ${audience.name}`} className="cursor-pointer">
                  <td><div className="font-semibold">{audience.name}</div>{audience.description ? <div className={cn("mt-1 max-w-xs truncate text-xs", muted)}>{audience.description}</div> : null}</td>
                  <td className={muted}>{unitNames.get(audience.unit) ?? `Unit ${audience.unit}`}</td>
                  <td className={cn("capitalize", muted)}>{audience.audience_type.replaceAll("_", " ")}</td>
                  <td className={muted}>{audience.expected_member_count?.toLocaleString() ?? "-"}</td>
                  <td><StatusBadge audience={audience} /></td>
                  <td className={muted}>{formatDate(audience.created_at)}</td>
                  <td className="text-right" onClick={(event) => event.stopPropagation()}>{accessRole !== "audience" ? <AudienceActions audience={audience} darkMode={darkMode} busy={busyAudienceId === audience.audience_id} onView={() => openAudience(audience)} onEdit={() => setModalAudience(audience)} onArchive={() => void archiveAudience(audience)} /> : <ActionMenu label={`Actions for ${audience.name}`} items={[{ label: "View audience", onSelect: () => openAudience(audience) }]} />}</td>
                </tr>
              ))}</tbody>
            </DataTable>
          </>
        ) : (
          <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {visibleAudiences.map((audience) => <Card key={audience.audience_id} onClick={() => openAudience(audience)} className={cn("cursor-pointer rounded-2xl border p-5 transition hover:-translate-y-0.5 hover:shadow-md", surface, border)}>
              <div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold">{audience.name}</h3><p className={cn("mt-1 text-xs", muted)}>{unitNames.get(audience.unit) ?? `Unit ${audience.unit}`}</p></div><StatusBadge audience={audience} /></div>
              <p className={cn("mt-4 min-h-10 text-sm", muted)}>{audience.description || "No description provided."}</p>
              <div className={cn("mt-4 flex items-center justify-between border-t pt-4 text-xs", border, muted)}><span className="capitalize">{audience.audience_type.replaceAll("_", " ")}</span><span>{audience.expected_member_count?.toLocaleString() ?? "—"} expected</span></div>
              {accessRole !== "audience" ? <div className="mt-4 flex justify-end" onClick={(event) => event.stopPropagation()}><AudienceActions audience={audience} darkMode={darkMode} busy={busyAudienceId === audience.audience_id} onView={() => openAudience(audience)} onEdit={() => setModalAudience(audience)} onArchive={() => void archiveAudience(audience)} /></div> : null}
            </Card>)}
          </div>
        )}
        {filtered.length > pageSize ? <TablePagination page={currentPage} pageSize={pageSize} total={filtered.length} onPageChange={setPage} /> : null}
      </DataTablePanel>

      {modalAudience !== undefined ? <AudienceModal darkMode={darkMode} units={units} audience={modalAudience} saving={saving} canAssignAdmin={accessRole !== "audience"} onClose={() => { if (!saving) setModalAudience(undefined); }} onSubmit={(values) => void saveAudience(values)} /> : null}
      {selectedAudience ? <AudienceDetailDrawer
        darkMode={darkMode}
        audience={selectedAudience}
        unitName={unitNames.get(selectedAudience.unit) ?? `Unit ${selectedAudience.unit}`}
        members={audienceUsers}
        admins={audienceAdmins}
        availableUsers={unitCandidates.filter((user) => !audienceUsers.some((member) => member.id === user.id))}
        loading={detailLoading}
        busy={detailBusy || busyAudienceId === selectedAudience.audience_id}
        error={detailError}
        canAssignAdmin={accessRole !== "audience"}
        onClose={() => setSelectedAudience(null)}
        onEdit={() => { setSelectedAudience(null); setModalAudience(selectedAudience); }}
        onArchive={() => void archiveAudience(selectedAudience)}
        onAddMembers={addAudienceMembers}
        onAssignAdmin={assignAudienceAdmin}
      /> : null}
      {toast ? <DashboardToast tone={toast.tone} title={toast.title} description={toast.description} onClose={() => setToast(null)} /> : null}
    </section>
  );
}

function AudienceActions({ audience, busy, onView, onEdit, onArchive }: {
  audience: WorkspaceAudience;
  darkMode: boolean;
  busy: boolean;
  onView: () => void;
  onEdit: () => void;
  onArchive: () => void;
}) {
  return <ActionMenu label={`Actions for ${audience.name}`} items={[
    { label: "View audience", onSelect: onView },
    { label: "Edit details", disabled: busy, onSelect: onEdit },
    ...(!audience.is_archived ? [{ label: "Archive audience", disabled: busy, destructive: true, onSelect: onArchive }] : []),
  ]} />;
}
