"use client";

import { useEffect, useMemo, useState } from "react";
import {
  DashboardToast,
  type DashboardToastTone,
} from "@/components/ui/DashboardToast";
import {
  getAssignedUnitAdmins,
  getTenantUnitDetail,
  getTenantUnitsOverview,
  getUnitAdminCandidates,
  getTenantUnits,
  type TenantUnitDetail,
  type TenantUnitListItem,
  type TenantUnitOverviewSummaryCards,
  type TenantUnitsPagination,
  type TenantUnitsPlanUsage,
} from "@/features/dashboard/api/tenant-units";
import { getReferenceData } from "@/features/onboarding/api/tenant-onboarding";
import { getTenantAudiences } from "@/features/dashboard/api/tenant-audiences";
import { SideDrawer } from "@/components/ui/SideDrawer";
import { readTenantLoginContext } from "@/lib/auth/tenant-session";
import { formatDate, formatNumber } from "@/lib/formatters";
import {
  OVERVIEW_METRICS,
  PLAN_UNIT_LIMIT,
  UNLIMITED_UNITS,
} from "./data";
import { CreateUnitModal } from "./modals";
import { UnitDetailSkeleton, UnitsEmptyState } from "./shared";
import type {
  OverviewMetric,
  AudienceSummary,
  AssignedUnitAdmin,
  UnitLifecycleStatus,
  UnitSummary,
  UnitsWorkspaceProps,
} from "./types";
import { UnitDetail, UnitsList, UnitsOverview } from "./views";

type ToastNotice = {
  tone: DashboardToastTone;
  title: string;
  description: string;
};

function formatCount(value: number) {
  return formatNumber(value, "0");
}

function formatCreatedAt(value: string) {
  return formatDate(value);
}

function normalizeLifecycleStatus(value: string): UnitLifecycleStatus {
  const normalized = value.trim().toUpperCase();
  if (
    normalized === "ACTIVE" ||
    normalized === "ARCHIVED" ||
    normalized === "RESTRICTED" ||
    normalized === "PENDING ARCHIVE"
  ) {
    return normalized;
  }

  return "ACTIVE";
}

function buildStatusMessage(unit: TenantUnitListItem, lifecycleStatus: UnitLifecycleStatus) {
  if (lifecycleStatus === "ARCHIVED") return "Archived and hidden from active operations";
  if (lifecycleStatus === "PENDING ARCHIVE") return "Pending archive review";
  if (lifecycleStatus === "RESTRICTED") return "Validation checks require admin review";
  return unit.critical_alerts_count > 0 ? "Operational with open alerts" : "All systems active";
}

function extractAdminSummary(value: unknown): string[] {
  if (typeof value === "string") {
    return value
      .split(/[;,]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  if (Array.isArray(value)) {
    return value
      .flatMap((item) => extractAdminSummary(item))
      .filter(Boolean);
  }

  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;

    if (typeof record.name === "string" && record.name.trim().length > 0) {
      return [record.name.trim()];
    }

    if (typeof record.full_name === "string" && record.full_name.trim().length > 0) {
      return [record.full_name.trim()];
    }

    if (typeof record.display_name === "string" && record.display_name.trim().length > 0) {
      return [record.display_name.trim()];
    }

    const firstName =
      typeof record.first_name === "string" ? record.first_name.trim() : "";
    const lastName =
      typeof record.last_name === "string" ? record.last_name.trim() : "";
    const combinedName = `${firstName} ${lastName}`.trim();
    if (combinedName.length > 0) {
      return [combinedName];
    }

    if (typeof record.label === "string" && record.label.trim().length > 0) {
      return [record.label.trim()];
    }
  }

  return [];
}

function mapUnit(unit: TenantUnitListItem): UnitSummary {
  const lifecycleStatus = normalizeLifecycleStatus(unit.lifecycle_status);
  const admins = extractAdminSummary(unit.assigned_admin_summary);

  return {
    id: unit.unit_id,
    name: unit.name,
    shortCode: unit.short_code,
    status: unit.status,
    type: unit.type,
    location: unit.location,
    city: unit.city,
    stateRegion: unit.state_region,
    country: unit.country,
    totalUsers: formatCount(unit.total_users),
    audiences: formatCount(unit.total_audiences),
    sessions: formatCount(unit.active_sessions),
    admins: admins.length > 0 ? admins : ["Unassigned"],
    organization: unit.organization_name,
    createdAt: formatCreatedAt(unit.created_at),
    updatedAt: unit.updated_at,
    statusLabel: lifecycleStatus === "ACTIVE" ? "Operational" : lifecycleStatus,
    statusMessage: buildStatusMessage(unit, lifecycleStatus),
    lifecycleStatus,
    criticalAlertsCount: unit.critical_alerts_count,
    affectedUsers: unit.total_users,
    affectedAudiences: unit.total_audiences,
    activeSessionsCount: unit.active_sessions,
    alerts: [],
  };
}

function mapUnitDetail(detail: TenantUnitDetail): UnitSummary {
  const lifecycleStatus = normalizeLifecycleStatus(detail.lifecycle_status);
  return {
    id: detail.unit_id,
    name: detail.name,
    shortCode: detail.short_code,
    status: detail.status,
    type: detail.type,
    description: detail.description,
    location: detail.location,
    city: detail.city,
    stateRegion: detail.state_region,
    country: detail.country,
    totalUsers: formatCount(detail.total_users),
    audiences: formatCount(detail.total_audiences),
    sessions: formatCount(detail.active_sessions),
    admins: ["Assigned via governance"],
    organization: detail.organization_name,
    createdAt: formatCreatedAt(detail.created_at),
    updatedAt: detail.updated_at,
    archivedAt: detail.archived_at,
    archiveReason: detail.archive_reason,
    statusLabel:
      lifecycleStatus === "ACTIVE"
        ? "Operational"
        : lifecycleStatus === "RESTRICTED"
          ? "Restricted"
          : lifecycleStatus,
    statusMessage:
      lifecycleStatus === "ARCHIVED"
        ? "Archived and hidden from active operations"
        : lifecycleStatus === "PENDING ARCHIVE"
          ? "Pending archive review"
          : lifecycleStatus === "RESTRICTED"
            ? "Validation checks require admin review"
            : detail.critical_alerts_count > 0
              ? "Operational with open alerts"
              : "All systems active",
    lifecycleStatus,
    criticalAlertsCount: detail.critical_alerts_count,
    affectedUsers: detail.total_users,
    affectedAudiences: detail.total_audiences,
    activeSessionsCount: detail.active_sessions,
    alerts: [],
  };
}

function buildPaginationItems(activePage: number, totalPages: number) {
  if (totalPages <= 1) return [1];
  const pages = new Set<number>([1, totalPages, activePage - 1, activePage, activePage + 1]);
  const sortedPages = [...pages].filter((page) => page > 0 && page <= totalPages).sort((a, b) => a - b);
  const items: Array<number | "..."> = [];

  sortedPages.forEach((page, index) => {
    const previous = sortedPages[index - 1];
    if (previous && page - previous > 1) {
      items.push("...");
    }
    items.push(page);
  });

  return items;
}

function createMetrics(units: UnitSummary[]): OverviewMetric[] {
  if (units.length === 0) {
    return OVERVIEW_METRICS.map((metric) => ({
      ...metric,
      value: "0",
    }));
  }

  const totalAudiences = units.reduce((sum, unit) => sum + unit.affectedAudiences, 0);
  const activeSessions = units.reduce((sum, unit) => sum + unit.activeSessionsCount, 0);
  const criticalAlerts = units.reduce((sum, unit) => sum + unit.criticalAlertsCount, 0);

  return [
    { ...OVERVIEW_METRICS[0], value: formatCount(units.length) },
    { ...OVERVIEW_METRICS[1], value: formatCount(totalAudiences) },
    { ...OVERVIEW_METRICS[2], value: formatCount(activeSessions) },
    { ...OVERVIEW_METRICS[3], value: formatCount(criticalAlerts) },
  ];
}

function createOverviewMetrics(summaryCards: TenantUnitOverviewSummaryCards): OverviewMetric[] {
  return [
    { ...OVERVIEW_METRICS[0], value: formatCount(summaryCards.totalUnits) },
    { ...OVERVIEW_METRICS[1], title: "Active Units", value: formatCount(summaryCards.activeUnits) },
    { ...OVERVIEW_METRICS[2], title: "Draft Units", value: formatCount(summaryCards.draftUnits) },
    { ...OVERVIEW_METRICS[3], title: "Archived Units", value: formatCount(summaryCards.archivedUnits), icon: OVERVIEW_METRICS[3].icon, titleClassName: undefined, valueClassName: undefined },
  ];
}

export function UnitsWorkspace({
  darkMode,
  role,
  accessRole,
  allowedUnitIds,
  view,
}: UnitsWorkspaceProps) {
  const canCreateUnits = accessRole === "super";
  const allowedUnitIdsKey = (allowedUnitIds ?? []).join(",");
  const allowedUnitIdSet = useMemo(
    () => accessRole === "super" ? null : new Set(allowedUnitIdsKey.split(",").filter(Boolean).map(Number)),
    [accessRole, allowedUnitIdsKey],
  );
  const [createUnitOpen, setCreateUnitOpen] = useState(false);
  const [openedUnitId, setOpenedUnitId] = useState<number | null>(null);
  const [units, setUnits] = useState<UnitSummary[]>([]);
  const [query, setQuery] = useState("");
  const [ordering, setOrdering] = useState("-created_at");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [tableLoading, setTableLoading] = useState(false);
  const [hasLoadedUnits, setHasLoadedUnits] = useState(false);
  const [error, setError] = useState("");
  const [pagination, setPagination] = useState<TenantUnitsPagination>({
    page: 1,
    pageSize: 0,
    total: 0,
    totalPages: 1,
    hasNext: false,
    hasPrevious: false,
  });
  const [planUsage, setPlanUsage] = useState<TenantUnitsPlanUsage | null>(null);
  const [unitTypeOptions, setUnitTypeOptions] = useState<Array<{ label: string; value: string }>>(
    [],
  );
  const [countryOptions, setCountryOptions] = useState<Array<{ label: string; value: string }>>(
    [],
  );
  const [adminOptions, setAdminOptions] = useState<Array<{ id: number; name: string; email: string }>>(
    [],
  );
  const [adminOptionsNote, setAdminOptionsNote] = useState("");
  const [assignedAdmins, setAssignedAdmins] = useState<AssignedUnitAdmin[]>([]);
  const [assignedAdminsLoading, setAssignedAdminsLoading] = useState(false);
  const [assignedAdminsError, setAssignedAdminsError] = useState("");
  const [detailUnit, setDetailUnit] = useState<UnitSummary | null>(null);
  const [detailLoading, setDetailLoading] = useState(true);
  const [detailError, setDetailError] = useState("");
  const [detailAudiences, setDetailAudiences] = useState<{ unitId: number; items: AudienceSummary[] } | null>(null);
  const [overviewUnits, setOverviewUnits] = useState<UnitSummary[]>([]);
  const [overviewMetrics, setOverviewMetrics] = useState<OverviewMetric[]>([]);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState("");
  const [overviewPlanUsage, setOverviewPlanUsage] = useState<TenantUnitsPlanUsage | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  function openUnit(unit: UnitSummary) {
    setOpenedUnitId(unit.id);
  }

  function closeUnit() {
    setOpenedUnitId(null);
  }

  function showToast(
    tone: DashboardToastTone,
    title: string,
    description: string,
  ) {
    setToast({ tone, title, description });
  }

  const loadUnits = async (
    nextPage = page,
    nextQuery = query,
    nextOrdering = ordering,
  ) => {
    setError("");
    if (allowedUnitIdSet) {
      const results = await Promise.all([...allowedUnitIdSet].map((id) => getTenantUnitDetail(id)));
      const visibleUnits = results
        .filter((result) => result.success && result.data)
        .map((result) => mapUnitDetail(result.data as TenantUnitDetail))
        .filter((unit) => unit.name.toLowerCase().includes(nextQuery.toLowerCase()));
      if (results.some((result) => !result.success)) {
        setError("Some assigned units could not be loaded.");
      }
      setUnits(visibleUnits);
      setPagination({ page: 1, pageSize: visibleUnits.length, total: visibleUnits.length, totalPages: 1, hasNext: false, hasPrevious: false });
      setHasLoadedUnits(true);
      return;
    }
    const result = await getTenantUnits({
      page: nextPage,
      search: nextQuery,
      ordering: nextOrdering,
    });

    if (!result.success) {
      setError(result.message);
      showToast("error", "Unable to load units", result.message);
      setHasLoadedUnits(true);
      return;
    }

    const visibleUnits = result.data.data.map(mapUnit);
    setUnits(visibleUnits);
    setPagination(result.data.meta.pagination);
    setPlanUsage(result.data.planUsage ?? null);
    setHasLoadedUnits(true);
  };

  const loadAssignedAdminsForUnit = async (unitId: number) => {
    setAssignedAdminsLoading(true);
    setAssignedAdminsError("");

    const result = await getAssignedUnitAdmins(unitId);

    if (!result.success) {
      setAssignedAdminsError(result.message);
      showToast("error", "Unable to load unit admins", result.message);
      setAssignedAdmins([]);
      setAssignedAdminsLoading(false);
      return;
    }

      setAssignedAdmins(
        result.data.results.map((admin) => ({
          id: admin.id,
          name: admin.name,
          email: admin.email,
          role:
          admin.role.toLowerCase().replaceAll("_", " ").includes("lead") ? "Lead Unit Admin"
            : admin.role.toLowerCase().replaceAll("_", " ").includes("read") ? "Read-Only Admin"
              : "Unit Admin",
        status:
          admin.status.toLowerCase() === "inactive" ? "Inactive"
            : admin.status.toLowerCase() === "pending" ? "Pending" : "Active",
        lastActive: admin.last_active,
      })),
    );
    setAssignedAdminsLoading(false);
  };

  useEffect(() => {
    if (view !== "overview") {
      return;
    }

    let cancelled = false;

    const loadOverview = async () => {
      setOverviewLoading(true);
      setOverviewError("");
      if (allowedUnitIdSet) {
        const results = await Promise.all([...allowedUnitIdSet].map((id) => getTenantUnitDetail(id)));
        if (cancelled) return;
        const visibleUnits = results.filter((result) => result.success && result.data).map((result) => mapUnitDetail(result.data as TenantUnitDetail));
        setOverviewUnits(visibleUnits);
        setOverviewMetrics(createMetrics(visibleUnits));
        setOverviewError(results.some((result) => !result.success) ? "Some assigned units could not be loaded." : "");
        setOverviewLoading(false);
        return;
      }
      const result = await getTenantUnitsOverview();

      if (cancelled) {
        return;
      }

      if (!result.success) {
        setOverviewError(result.message);
        showToast("error", "Unable to load units overview", result.message);
        setOverviewUnits([]);
        setOverviewMetrics([]);
        setOverviewLoading(false);
        return;
      }

      const visibleOverviewUnits = result.data.data.featuredUnits.map(mapUnit);
      setOverviewUnits(visibleOverviewUnits);
      setOverviewMetrics(createOverviewMetrics(result.data.data.summaryCards));
      setOverviewPlanUsage(result.data.planUsage ?? null);
      setOverviewLoading(false);
    };

    void loadOverview();

    return () => {
      cancelled = true;
    };
  }, [view, allowedUnitIdSet]);

  useEffect(() => {
    const loadSupportData = async () => {
      const referenceData = await getReferenceData();
      setUnitTypeOptions(referenceData.unitTypeOptions);
      setCountryOptions(referenceData.countryOptions ?? []);

      const organizationId = readTenantLoginContext()?.organizationId;
      if (!organizationId) {
        setAdminOptionsNote("Sign in context is missing the organization id, so live unit-admin assignment cannot be loaded yet.");
        return;
      }

      const adminCandidatesResult = await getUnitAdminCandidates(organizationId);

      if (!adminCandidatesResult.success) {
        setAdminOptions([]);
        setAdminOptionsNote(adminCandidatesResult.message);
        return;
      }

      setAdminOptions(adminCandidatesResult.data.results);
      setAdminOptionsNote(
        adminCandidatesResult.data.note ||
          (adminCandidatesResult.data.results.length === 0
            ? "No live assignable admins are available yet. Add or accept an admin first, then assign during unit creation."
            : ""),
      );
    };

    void loadSupportData();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      if (hasLoadedUnits) {
        setTableLoading(true);
      } else {
        setLoading(true);
      }
      await loadUnits(page, query, ordering);
      if (!cancelled) {
        setLoading(false);
        setTableLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [hasLoadedUnits, page, query, ordering, allowedUnitIdSet]);

  useEffect(() => {
    if (openedUnitId === null) {
      return;
    }

    const unitId = openedUnitId;
    if (!unitId) {
      return;
    }

    if (allowedUnitIdSet && !allowedUnitIdSet.has(unitId)) {
      return;
    }

    let cancelled = false;

    const loadDetail = async () => {
      setDetailLoading(true);
      setDetailError("");
      const result = await getTenantUnitDetail(unitId);

      if (cancelled) {
        return;
      }

      if (!result.success) {
        setDetailError(result.message);
        showToast("error", "Unable to load unit", result.message);
        setDetailUnit(null);
        setDetailLoading(false);
        return;
      }

      if (!result.data) {
        setDetailError("Unit detail payload was empty.");
        showToast(
          "error",
          "Unable to load unit",
          "The server returned an empty unit profile.",
        );
        setDetailUnit(null);
        setDetailLoading(false);
        return;
      }

      setDetailUnit(mapUnitDetail(result.data));
      setDetailLoading(false);
    };

    void loadDetail();
    void getTenantAudiences({ unit_id: unitId, page_size: 100 }).then((result) => {
      if (cancelled) return;
      if (result.success) {
        setDetailAudiences({ unitId, items: result.data.results.filter((audience) => audience.unit === unitId).map((audience) => ({
          name: audience.name,
          admin: "—",
          totalUsers: audience.member_count === undefined ? "—" : formatCount(audience.member_count),
          status: audience.is_archived ? "ARCHIVED" : audience.is_active ? "ACTIVE" : "INACTIVE",
        })) });
      }
    });
    void Promise.resolve().then(() => {
      if (!cancelled) void loadAssignedAdminsForUnit(unitId);
    });

    return () => {
      cancelled = true;
    };
  }, [allowedUnitIdSet, openedUnitId]);

  const primaryUnit =
    (detailUnit?.id === openedUnitId ? detailUnit : null) ??
    units.find((unit) => unit.id === openedUnitId);
  const totalUnits = planUsage?.units_used ?? pagination.total ?? units.length;
  const unitLimit = planUsage?.unit_limit ?? PLAN_UNIT_LIMIT;
  const unitUsageText =
    planUsage && unitLimit <= 0
      ? `${totalUnits} / Unlimited`
      : UNLIMITED_UNITS
        ? `${totalUnits} / Unlimited`
        : `${totalUnits} / ${unitLimit}`;
  const planLimitReached =
    planUsage?.creation_blocked ?? (!UNLIMITED_UNITS && totalUnits >= PLAN_UNIT_LIMIT);
  const paginationItems = useMemo(
    () => buildPaginationItems(pagination.page, pagination.totalPages),
    [pagination.page, pagination.totalPages],
  );
  const metrics = useMemo(() => createMetrics(units), [units]);
  const overviewUnitCount = overviewPlanUsage?.units_used ?? overviewUnits.length;
  const overviewUnitLimit = overviewPlanUsage?.unit_limit ?? PLAN_UNIT_LIMIT;
  const overviewUnitUsageText =
    overviewPlanUsage && overviewUnitLimit <= 0
      ? `${overviewUnitCount} / Unlimited`
      : UNLIMITED_UNITS
        ? `${overviewUnitCount} / Unlimited`
        : `${overviewUnitCount} / ${overviewUnitLimit}`;
  const overviewPlanLimitReached =
    overviewPlanUsage?.creation_blocked ??
    (!UNLIMITED_UNITS && overviewUnitCount >= PLAN_UNIT_LIMIT);

  return (
    <>
      <section className="pb-10">
        {view === "overview" ? (
          <UnitsOverview
            darkMode={darkMode}
            onOpenCreateUnit={() => setCreateUnitOpen(true)}
            canCreateUnits={canCreateUnits}
            unitUsageText={overviewUnitUsageText}
            planLimitReached={overviewPlanLimitReached}
            gridUnits={overviewUnits}
            tableUnits={units}
            loading={overviewLoading || loading}
            tableLoading={tableLoading}
            error={overviewError}
            tableError={error}
            query={query}
            onQueryChange={(value) => {
              setPage(1);
              setQuery(value);
            }}
            ordering={ordering}
            onOrderingChange={(value) => {
              setPage(1);
              setOrdering(value);
            }}
            activePage={pagination.page}
            paginationItems={paginationItems}
            totalUnits={pagination.total}
            hasPreviousPage={pagination.hasPrevious}
            hasNextPage={pagination.hasNext}
            onPreviousPage={() => setPage((current) => Math.max(1, current - 1))}
            onNextPage={() =>
              setPage((current) => Math.min(pagination.totalPages, current + 1))
            }
            onPageChange={setPage}
            onOpenUnit={openUnit}
            metrics={overviewMetrics}
          />
        ) : null}

        {view === "list" ? (
          <UnitsList
            onOpenUnit={openUnit}
            darkMode={darkMode}
            onOpenCreateUnit={() => setCreateUnitOpen(true)}
            canCreateUnits={canCreateUnits}
            unitUsageText={unitUsageText}
            planLimitReached={planLimitReached}
            units={units}
            loading={loading}
            tableLoading={tableLoading}
            error={error}
            query={query}
            onQueryChange={(value) => {
              setPage(1);
              setQuery(value);
            }}
            ordering={ordering}
            onOrderingChange={(value) => {
              setPage(1);
              setOrdering(value);
            }}
            activePage={pagination.page}
            paginationItems={paginationItems}
            totalUnits={pagination.total}
            hasPreviousPage={pagination.hasPrevious}
            hasNextPage={pagination.hasNext}
            onPreviousPage={() => setPage((current) => Math.max(1, current - 1))}
            onNextPage={() =>
              setPage((current) => Math.min(pagination.totalPages, current + 1))
            }
            onPageChange={setPage}
            metrics={metrics}
          />
        ) : null}

        {openedUnitId !== null ? (
          detailLoading && !primaryUnit ? (
            <SideDrawer title="Unit profile" description="Loading unit details..." onClose={closeUnit} darkMode={darkMode} busy>
              <div className="p-5 sm:p-6"><UnitDetailSkeleton darkMode={darkMode} /></div>
            </SideDrawer>
          ) : primaryUnit ? (
            <UnitDetail
              darkMode={darkMode}
              unit={primaryUnit}
              audiences={detailAudiences?.unitId === primaryUnit.id ? detailAudiences.items : []}
              assignedAdmins={assignedAdmins}
              availableUnits={units.filter((unitValue) => unitValue.id !== primaryUnit.id)}
              isUnitRole={role === "unit"}
              loading={detailLoading}
              assignedAdminsLoading={assignedAdminsLoading}
              assignedAdminsError={assignedAdminsError}
              detailError={detailError}
              existingUnitNames={units.map((unitValue) => unitValue.name)}
              unitTypeOptions={unitTypeOptions}
              countryOptions={countryOptions}
              adminOptions={adminOptions}
              adminOptionsNote={adminOptionsNote}
              onClose={closeUnit}
              onViewUnit={(id) => setOpenedUnitId(id)}
              onUnitUpdated={async () => {
                const unitId = primaryUnit.id;
                await loadUnits(page, query, ordering);
                const detailResult = await getTenantUnitDetail(unitId);
                if (detailResult.success && detailResult.data) {
                  setDetailUnit(mapUnitDetail(detailResult.data));
                }
                showToast(
                  "success",
                  "Unit updated",
                  `${primaryUnit.name} was updated successfully.`,
                );
              }}
              onAssignedAdminChange={async () => {
                const unitId = primaryUnit.id;
                await loadUnits(page, query, ordering);
                await loadAssignedAdminsForUnit(unitId);
                showToast(
                  "success",
                  "Administrator assignment updated",
                  `Administrator access for ${primaryUnit.name} was updated.`,
                );
              }}
              onArchived={async () => {
                const unitId = primaryUnit.id;
                await loadUnits(page, query, ordering);
                const detailResult = await getTenantUnitDetail(unitId);
                if (detailResult.success && detailResult.data) {
                  setDetailUnit(mapUnitDetail(detailResult.data));
                }
                showToast(
                  "success",
                  "Unit archived",
                  `${primaryUnit.name} was archived successfully.`,
                );
              }}
            />
          ) : (
            <UnitsEmptyState
              darkMode={darkMode}
              title="Unit unavailable"
              body="We could not find a live unit record for this page. Return to the units list or create a new unit."
              actionLabel="Create New Unit"
              onAction={() => setCreateUnitOpen(true)}
            />
          )
        ) : null}
      </section>

      {canCreateUnits ? <CreateUnitModal
        onViewUnit={(id) => { setCreateUnitOpen(false); setOpenedUnitId(id); }}
        darkMode={darkMode}
        open={createUnitOpen}
        onClose={() => setCreateUnitOpen(false)}
        planLimitReached={planLimitReached}
        existingUnitNames={units.map((unit) => unit.name)}
        unitTypeOptions={unitTypeOptions}
        countryOptions={countryOptions}
        adminOptions={adminOptions}
        adminOptionsNote={adminOptionsNote}
        onCreated={async () => {
          setPage(1);
          await loadUnits(1, query, ordering);
          showToast(
            "success",
            "Unit created",
            "The new unit was created successfully.",
          );
        }}
      /> : null}
      {toast ? (
        <DashboardToast
          tone={toast.tone}
          title={toast.title}
          description={toast.description}
          onClose={() => setToast(null)}
        />
      ) : null}
    </>
  );
}
