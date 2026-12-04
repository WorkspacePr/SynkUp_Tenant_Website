"use client";

import { useMemo } from "react";

import { DataTable } from "@/components/ui/DataTable";
import { DataTablePanel } from "@/components/ui/DataTablePanel";
import { ActionMenu } from "@/components/ui/ActionMenu";
import {
  AvatarSeed,
  PaginationControl,
  TableFilterBar,
  toTitleCase,
  UnitStatusPill,
  UnitsTableSkeleton,
} from "../shared";
import type { FilterSegment, UnitSummary } from "../types";

export function UnitTablePanel({
  darkMode,
  units = [],
  tableLoading = false,
  error = "",
  query = "",
  onQueryChange,
  ordering = "-created_at",
  onOrderingChange,
  activePage = 1,
  paginationItems = [1],
  totalUnits = 0,
  hasPreviousPage = false,
  hasNextPage = false,
  onPreviousPage,
  onNextPage,
  onPageChange,
  showControls = true,
  statusFilter = "all",
  onStatusFilterChange,
  segment = "all",
  onSegmentChange,
  onOpenUnit,
}: {
  darkMode: boolean;
  units?: UnitSummary[];
  tableLoading?: boolean;
  error?: string;
  query?: string;
  onQueryChange?: (value: string) => void;
  ordering?: string;
  onOrderingChange?: (value: string) => void;
  activePage?: number;
  paginationItems?: Array<number | "...">;
  totalUnits?: number;
  hasPreviousPage?: boolean;
  hasNextPage?: boolean;
  onPreviousPage?: () => void;
  onNextPage?: () => void;
  onPageChange?: (page: number) => void;
  showControls?: boolean;
  statusFilter?: string;
  onStatusFilterChange?: (value: string) => void;
  segment?: string;
  onSegmentChange?: (value: string) => void;
  onOpenUnit?: (unit: UnitSummary) => void;
}) {
  const filteredUnits = useMemo(() => {
    return units.filter((unit) => {
      const matchesStatus =
        statusFilter === "all" || unit.lifecycleStatus === statusFilter;
      const matchesSegment =
        segment === "all" ||
        (segment === "healthy" && unit.lifecycleStatus === "ACTIVE") ||
        (segment === "attention" && unit.lifecycleStatus !== "ACTIVE");

      return matchesStatus && matchesSegment;
    });
  }, [segment, statusFilter, units]);

  const unitSegments: FilterSegment[] = [
    { label: "All", value: "all", count: units.length },
    {
      label: "Healthy",
      value: "healthy",
      count: units.filter((unit) => unit.lifecycleStatus === "ACTIVE").length,
    },
    {
      label: "Needs Review",
      value: "attention",
      count: units.filter((unit) => unit.lifecycleStatus !== "ACTIVE").length,
    },
  ];

  return (
    <>
      {showControls ? (
        <TableFilterBar
          darkMode={darkMode}
          searchPlaceholder="Search unit or admin"
          searchValue={query}
          onSearchChange={(value) => onQueryChange?.(value)}
          selects={[
            {
              label: "Sort",
              value: ordering,
              onChange: (value) => onOrderingChange?.(value),
              options: [
                { label: "Newest first", value: "-created_at" },
                { label: "Oldest first", value: "created_at" },
                { label: "Name A-Z", value: "name" },
                { label: "Name Z-A", value: "-name" },
              ],
              className: "min-w-40",
            },
            {
              label: "Status",
              value: statusFilter,
              onChange: (value) =>
                onStatusFilterChange ? onStatusFilterChange(value) : undefined,
              options: [
                { label: "All statuses", value: "all" },
                { label: "Active", value: "ACTIVE" },
                { label: "Restricted", value: "RESTRICTED" },
                { label: "Archived", value: "ARCHIVED" },
                { label: "Pending Archive", value: "PENDING ARCHIVE" },
              ],
              className: "min-w-40",
            },
          ]}
          segments={unitSegments}
          activeSegment={segment}
          onSegmentChange={(value) =>
            onSegmentChange ? onSegmentChange(value) : undefined
          }
        />
      ) : null}
    <DataTablePanel darkMode={darkMode} className="mt-4">
      {error && units.length > 0 ? <p role="status" className="border-b border-border px-5 py-2 text-xs text-amber-700 dark:text-amber-300">Could not refresh units. Showing the last loaded results. {error}</p> : null}
      {tableLoading && units.length > 0 ? <span role="status" className="sr-only">Updating units</span> : null}
      {tableLoading && units.length === 0 ? (
          <UnitsTableSkeleton darkMode={darkMode} rows={5} columns={7} />
        ) : (
          <DataTable darkMode={darkMode} minWidthClassName="min-w-full">
            <thead><tr><th>Unit</th><th>Unit Admin</th><th>Total Audiences</th><th>Total Users</th><th>Active Sessions</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
            <tbody>
              {error && units.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-[#dc2626]">
                    {error}
                  </td>
                </tr>
              ) : filteredUnits.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                    No units found for this view.
                  </td>
                </tr>
              ) : (
                filteredUnits.map((unit) => (
                  <tr key={unit.id} className="cursor-pointer" tabIndex={0} role="link" aria-label={`View ${unit.name}`} onClick={() => onOpenUnit?.(unit)} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); onOpenUnit?.(unit); } }}>
                    <td className="font-semibold">{toTitleCase(unit.name)}</td>
                    <td>
                      <div className="flex items-center gap-2">
                        <AvatarSeed seed={unit.name} />
                        <span>{unit.admins[0]}</span>
                      </div>
                    </td>
                    <td className="text-muted-foreground">{unit.audiences}</td>
                    <td className="text-muted-foreground">{unit.totalUsers}</td>
                    <td className="text-muted-foreground">{unit.sessions}</td>
                    <td>
                      <UnitStatusPill status={unit.lifecycleStatus} />
                    </td>
                    <td className="text-right" onClick={(event) => event.stopPropagation()}>
                      <ActionMenu label={`Actions for ${unit.name}`} items={[{ label: "View unit", onSelect: () => onOpenUnit?.(unit) }]} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </DataTable>
        )}

      <PaginationControl
        darkMode={darkMode}
        summary={`Showing ${filteredUnits.length} of ${totalUnits} units`}
        items={paginationItems}
        activePage={activePage}
        hasPreviousPage={hasPreviousPage}
        hasNextPage={hasNextPage}
        onPreviousPage={onPreviousPage}
        onNextPage={onNextPage}
        onPageChange={onPageChange}
      />
    </DataTablePanel>
    </>
  );
}
