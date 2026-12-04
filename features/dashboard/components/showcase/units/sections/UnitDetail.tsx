"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  BellRing,
  Building2,
  CalendarDays,
  Monitor,
  Pencil,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/Button";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { SideDrawer } from "@/components/ui/SideDrawer";
import { Card } from "@/components/ui/Card";
import { cn } from "@/utils";
import { LIFECYCLE_STATES } from "../data";
import {
  ArchiveUnitModal,
  AssignAdminModal,
  EditUnitModal,
  MoveUsersModal,
} from "../modals";
import {
  DetailMetricCard,
  StatusStateChip,
  UnitDetailSkeleton,
  UnitStatusPill,
} from "../shared";
import type {
  AssignedUnitAdmin,
  AudienceSummary,
  FilterOption,
  FilterSegment,
  UnitSummary,
} from "../types";
import { InlineStateCard } from "./InlineStateCard";
import {
  ArchiveReadinessPanel,
  AssignedAdminsSection,
  AudiencesSection,
  type ArchiveDependencyItem,
  UnitAlertsDrawer,
} from "./UnitDetailPanels";

export function UnitDetail({
  darkMode,
  unit,
  audiences,
  assignedAdmins,
  availableUnits = [],
  isUnitRole,
  loading = false,
  assignedAdminsLoading = false,
  assignedAdminsError = "",
  detailError = "",
  existingUnitNames = [],
  unitTypeOptions,
  countryOptions,
  adminOptions,
  adminOptionsNote,
  onUnitUpdated,
  onAssignedAdminChange,
  onArchived,
  onClose,
  onViewUnit,
}: {
  darkMode: boolean;
  unit: UnitSummary;
  audiences: AudienceSummary[];
  assignedAdmins: AssignedUnitAdmin[];
  availableUnits?: UnitSummary[];
  isUnitRole: boolean;
  loading?: boolean;
  assignedAdminsLoading?: boolean;
  assignedAdminsError?: string;
  detailError?: string;
  existingUnitNames?: string[];
  unitTypeOptions?: Array<{ label: string; value: string }>;
  countryOptions?: Array<{ label: string; value: string }>;
  adminOptions?: Array<{ id: number; name: string; email: string }>;
  adminOptionsNote?: string;
  onUnitUpdated?: () => Promise<void> | void;
  onAssignedAdminChange?: () => Promise<void> | void;
  onArchived?: () => Promise<void> | void;
  onClose: () => void;
  onViewUnit?: (id: number) => void;
}) {
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [assignAdminOpen, setAssignAdminOpen] = useState(false);
  const [editUnitOpen, setEditUnitOpen] = useState(false);
  const [moveUsersOpen, setMoveUsersOpen] = useState(false);

  const scrollToSection = (sectionId: string) => {
    const target = document.getElementById(sectionId);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const archiveDependencies = useMemo<ArchiveDependencyItem[]>(
    () =>
      (
        [
          {
            key: "users",
            label: "Users blocking archive",
            count: unit.affectedUsers,
            countLabel: unit.totalUsers,
            description:
              "Move or deactivate users in this unit before archiving.",
            ctaLabel: "Move users",
            targetId: "unit-users-blocker",
          },
          {
            key: "audiences",
            label: "Audiences blocking archive",
            count: unit.affectedAudiences,
            countLabel: unit.audiences,
            description:
              "Archive audiences in this unit before archiving the unit itself.",
            ctaLabel: "Archive audiences",
            targetId: "unit-audiences-section",
          },
          {
            key: "sessions",
            label: "Active sessions blocking archive",
            count: unit.activeSessionsCount,
            countLabel: unit.sessions,
            description:
              "Close active sessions before retrying the unit archive request.",
            ctaLabel: "Close active sessions",
            targetId: "unit-sessions-blocker",
          },
        ] satisfies ArchiveDependencyItem[]
      ).filter((item) => item.count > 0),
    [
      unit.activeSessionsCount,
      unit.affectedAudiences,
      unit.affectedUsers,
      unit.audiences,
      unit.sessions,
      unit.totalUsers,
    ],
  );

  const archiveBlocked =
    unit.lifecycleStatus !== "ARCHIVED" && archiveDependencies.length > 0;

  const alertBreakdown = useMemo(
    () => ({
      critical: unit.alerts.filter((alert) => alert.state === "critical")
        .length,
      warning: unit.alerts.filter((alert) => alert.state === "warning").length,
      healthy: unit.alerts.filter((alert) => alert.state === "healthy").length,
    }),
    [unit.alerts],
  );

  const [adminSearch, setAdminSearch] = useState("");
  const [adminRoleFilter, setAdminRoleFilter] = useState("all");
  const [adminSegment, setAdminSegment] = useState("all");
  const [audienceSearch, setAudienceSearch] = useState("");
  const [audienceAdminFilter, setAudienceAdminFilter] = useState("all");
  const [audienceSegment, setAudienceSegment] = useState("all");

  const filteredAssignedAdmins = useMemo(() => {
    return assignedAdmins.filter((admin) => {
      const normalizedQuery = adminSearch.trim().toLowerCase();
      const matchesQuery =
        normalizedQuery.length === 0 ||
        admin.name.toLowerCase().includes(normalizedQuery) ||
        admin.email.toLowerCase().includes(normalizedQuery);

      const matchesRole =
        adminRoleFilter === "all" || admin.role === adminRoleFilter;
      const matchesStatus =
        adminSegment === "all" || admin.status.toLowerCase() === adminSegment;

      return matchesQuery && matchesRole && matchesStatus;
    });
  }, [adminRoleFilter, adminSearch, adminSegment, assignedAdmins]);

  const adminSegments: FilterSegment[] = [
    { label: "All", value: "all", count: assignedAdmins.length },
    {
      label: "Active",
      value: "active",
      count: assignedAdmins.filter((admin) => admin.status === "Active").length,
    },
    {
      label: "Pending",
      value: "pending",
      count: assignedAdmins.filter((admin) => admin.status === "Pending")
        .length,
    },
    {
      label: "Inactive",
      value: "inactive",
      count: assignedAdmins.filter((admin) => admin.status === "Inactive")
        .length,
    },
  ];

  const audienceAdminOptions: FilterOption[] = [
    { label: "All admins", value: "all" },
    ...Array.from(new Set(audiences.map((audience) => audience.admin))).map(
      (admin) => ({
        label: admin,
        value: admin,
      }),
    ),
  ];

  const filteredAudiences = useMemo(() => {
    return audiences.filter((audience) => {
      const normalizedQuery = audienceSearch.trim().toLowerCase();
      const matchesQuery =
        normalizedQuery.length === 0 ||
        audience.name.toLowerCase().includes(normalizedQuery) ||
        audience.admin.toLowerCase().includes(normalizedQuery);

      const matchesAdmin =
        audienceAdminFilter === "all" || audience.admin === audienceAdminFilter;
      const matchesStatus =
        audienceSegment === "all" ||
        audience.status.toLowerCase() === audienceSegment;

      return matchesQuery && matchesAdmin && matchesStatus;
    });
  }, [audienceAdminFilter, audienceSearch, audienceSegment, audiences]);

  const audienceSegments: FilterSegment[] = [
    { label: "All", value: "all", count: audiences.length },
    {
      label: "Live",
      value: "live",
      count: audiences.filter((audience) => audience.status === "LIVE").length,
    },
    {
      label: "Review",
      value: "review",
      count: audiences.filter((audience) => audience.status === "REVIEW")
        .length,
    },
    {
      label: "Flagged",
      value: "flagged",
      count: audiences.filter((audience) => audience.status === "FLAGGED")
        .length,
    },
  ];

  if (loading) {
    return (
      <SideDrawer title="Unit profile" description="Loading unit details..." onClose={onClose} darkMode={darkMode} busy>
        <div className="p-5 sm:p-6"><UnitDetailSkeleton darkMode={darkMode} /></div>
      </SideDrawer>
    );
  }

  return (
    <>
      <SideDrawer title="Unit profile" description="Details, people, audiences, and unit health" onClose={onClose} darkMode={darkMode}>
          <div className="px-5 pb-8 pt-5 sm:px-6">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.08em]">
            <h2
              className={cn(
                "text-[2rem] font-semibold tracking-[-0.04em] normal-case",
                darkMode ? "text-white" : "text-black",
              )}
            >
              {unit.name}
            </h2>
            <UnitStatusPill status={unit.lifecycleStatus} />
          </div>

          <div className="flex items-center gap-2">
            {!isUnitRole ? (
              <Button
                variant="outline"
                className="min-h-11 rounded-xl px-5 py-3 text-sm"
                onClick={() => setEditUnitOpen(true)}
              >
                <Pencil className="h-4 w-4" />
                Edit Unit
              </Button>
            ) : null}

            <ActionMenu label={`Actions for ${unit.name}`} items={[
              { label: "View audiences", onSelect: () => scrollToSection("unit-audiences-section") },
              ...(!isUnitRole ? [
                { label: "Assign or reassign admin", onSelect: () => setAssignAdminOpen(true) },
                { label: "Archive unit", destructive: true, onSelect: () => setArchiveOpen(true) },
              ] : []),
            ]} />
          </div>
        </div>

        <div
          className={cn(
            "mt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm",
            darkMode ? "text-slate-300" : "text-slate-600",
          )}
        >
          <span className="inline-flex items-center gap-2">
            <Building2 className="h-4 w-4" />
            {unit.organization}
          </span>
          <span className="inline-flex items-center gap-2">
            <CalendarDays className="h-4 w-4" />
            Created: {unit.createdAt}
          </span>
        </div>

        <div
          className={cn(
            "mt-2 text-sm",
            darkMode ? "text-slate-300" : "text-slate-600",
          )}
        >
          Admins: {unit.admins.slice(0, 2).join(", ")}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {LIFECYCLE_STATES.map((state) => (
            <StatusStateChip
              key={state}
              status={state}
              active={state === unit.lifecycleStatus}
              darkMode={darkMode}
            />
          ))}
        </div>

        {detailError ? (
          <InlineStateCard
            darkMode={darkMode}
            title="Using summary data"
            body={detailError}
          />
        ) : null}

        <div className="mt-5 grid gap-5">
          <Card
            className="rounded-[22px] border-none p-6 text-black"
            style={{ backgroundColor: "#28b463" }}
          >
            <div className="flex items-start justify-between gap-4 text-white">
              <div className="text-[18px] font-medium tracking-[0.08em]">
                STATUS
              </div>
              <Monitor className="h-10 w-10" />
            </div>
            <div className="mt-10 text-[2.5rem] font-semibold leading-none text-white">
              {unit.statusLabel}
            </div>
            <div className="mt-3 text-3xl text-white">{unit.statusMessage}</div>
          </Card>

          <div className="grid gap-5 md:grid-cols-2">
            <DetailMetricCard
              darkMode={darkMode}
              title="Total Users"
              value={unit.totalUsers}
              icon={<Users className="h-9 w-9" />}
            />
            <DetailMetricCard
              darkMode={darkMode}
              title="Total Audiences"
              value={unit.audiences}
              icon={<Users className="h-9 w-9" />}
            />
            <DetailMetricCard
              darkMode={darkMode}
              title="Active Sessions"
              value={unit.sessions}
              icon={<Activity className="h-9 w-9 text-[#22c55e]" />}
            />
            <button
              type="button"
              onClick={() => setAlertsOpen(true)}
              className="text-left"
            >
              <DetailMetricCard
                darkMode={darkMode}
                title="Critical Alerts"
                value={String(unit.criticalAlertsCount)}
                icon={<BellRing className="h-9 w-9 text-[#ff2d2d]" />}
                titleClassName="text-[#ff2d2d]"
                valueClassName="text-[#ff2d2d]"
                interactive
                helperText="Open filtered unit alerts"
              />
            </button>
          </div>
        </div>

        <ArchiveReadinessPanel
          darkMode={darkMode}
          isUnitRole={isUnitRole}
          dependencies={archiveBlocked ? archiveDependencies : []}
          onMoveUsers={() => setMoveUsersOpen(true)}
          onReviewArchive={() => setArchiveOpen(true)}
          onNavigate={(dependency) =>
            dependency.key === "users"
              ? setMoveUsersOpen(true)
              : scrollToSection(dependency.targetId)
          }
        />

        <AssignedAdminsSection
          darkMode={darkMode}
          isUnitRole={isUnitRole}
          assignedAdmins={assignedAdmins}
          filteredAssignedAdmins={filteredAssignedAdmins}
          assignedAdminsLoading={assignedAdminsLoading}
          assignedAdminsError={assignedAdminsError}
          adminSearch={adminSearch}
          onAdminSearchChange={setAdminSearch}
          adminRoleFilter={adminRoleFilter}
          onAdminRoleFilterChange={setAdminRoleFilter}
          adminSegments={adminSegments}
          adminSegment={adminSegment}
          onAdminSegmentChange={setAdminSegment}
          onAssignAdmin={() => setAssignAdminOpen(true)}
        />

        <AudiencesSection
          darkMode={darkMode}
          audiences={audiences}
          filteredAudiences={filteredAudiences}
          audienceSearch={audienceSearch}
          onAudienceSearchChange={setAudienceSearch}
          audienceAdminFilter={audienceAdminFilter}
          onAudienceAdminFilterChange={setAudienceAdminFilter}
          audienceAdminOptions={audienceAdminOptions}
          audienceSegments={audienceSegments}
          audienceSegment={audienceSegment}
          onAudienceSegmentChange={setAudienceSegment}
        />
          </div>
      </SideDrawer>

      <UnitAlertsDrawer
        darkMode={darkMode}
        open={alertsOpen}
        unitName={unit.name}
        alerts={unit.alerts}
        alertBreakdown={alertBreakdown}
        onClose={() => setAlertsOpen(false)}
      />

      <ArchiveUnitModal
        darkMode={darkMode}
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        unit={unit}
        onArchived={onArchived}
      />
      <EditUnitModal
        onViewUnit={onViewUnit}
        key={`${unit.id}-${editUnitOpen ? "open" : "closed"}`}
        darkMode={darkMode}
        open={editUnitOpen}
        onClose={() => setEditUnitOpen(false)}
        unit={unit}
        existingUnitNames={existingUnitNames}
        unitTypeOptions={unitTypeOptions}
        countryOptions={countryOptions}
        adminOptions={adminOptions}
        adminOptionsNote={adminOptionsNote}
        onUpdated={onUnitUpdated}
      />
      <AssignAdminModal
        darkMode={darkMode}
        open={assignAdminOpen}
        onClose={() => setAssignAdminOpen(false)}
        unit={unit}
        assignedAdmins={assignedAdmins}
        adminOptions={adminOptions}
        adminOptionsNote={adminOptionsNote}
        onAssigned={onAssignedAdminChange}
      />
      <MoveUsersModal
        onViewUnit={onViewUnit}
        darkMode={darkMode}
        open={moveUsersOpen}
        onClose={() => setMoveUsersOpen(false)}
        unit={unit}
        availableUnits={availableUnits}
      />
    </>
  );
}
