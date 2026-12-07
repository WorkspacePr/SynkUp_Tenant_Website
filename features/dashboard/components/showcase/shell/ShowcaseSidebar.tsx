"use client";

import { X } from "lucide-react";

import { BrandLogo } from "@/components/ui/BrandLogo";
import { cn } from "@/utils";

import { SidebarItem, ThemeSwitch } from "../cards/ShowcaseParts";
import type { NavItem, RoleKey } from "../types";

type ShowcaseSidebarProps = {
  darkMode: boolean;
  sidebarCollapsed: boolean;
  role: RoleKey;
  navMain: NavItem[];
  navBottom: NavItem[];
  expandedGroups: Record<string, boolean>;
  onToggleGroup: (label: string, hasChildren: boolean) => void;
  themePreference: "light" | "dark";
  onThemeChange: (value: "light" | "dark") => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  navigationDisabled?: boolean;
};

export function ShowcaseSidebar({
  darkMode,
  sidebarCollapsed,
  role,
  navMain,
  navBottom,
  expandedGroups,
  onToggleGroup,
  themePreference,
  onThemeChange,
  mobileOpen,
  onCloseMobile,
  navigationDisabled = false,
}: ShowcaseSidebarProps) {
  const sidebarContent = (
    <div className="flex min-h-full flex-col px-4 py-5 sm:px-5 sm:py-6">
      <div>
        <BrandLogo
          priority
          showLabel={!sidebarCollapsed}
          className={cn("mb-10", sidebarCollapsed && "justify-center")}
          imageClassName="h-12 w-12"
          labelClassName={cn(
            "text-[30px] font-semibold tracking-tighter",
            "text-foreground",
          )}
        />

        {!sidebarCollapsed ? (
          <div className="mb-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
            Workspace
          </div>
        ) : null}

        <nav
          className={cn("space-y-1.5", navigationDisabled && "pointer-events-none opacity-45")}
        >
          {navMain.map((item) => (
            <SidebarItem
              key={item.label}
              item={item}
              darkMode={darkMode}
              collapsed={sidebarCollapsed}
              expanded={
                expandedGroups[`${role}-${item.label}`] ?? Boolean(item.active)
              }
              onToggle={() => onToggleGroup(item.label, Boolean(item.children?.length))}
            />
          ))}
        </nav>
      </div>

      <div className="mt-8 dark:border-slate-800">
        <div className={cn("mb-4", sidebarCollapsed && "flex justify-center")}>
          {!sidebarCollapsed ? (
            <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
              Appearance
            </div>
          ) : null}

          <ThemeSwitch
            themePreference={themePreference}
            onChange={onThemeChange}
            darkShell={darkMode}
            collapsed={sidebarCollapsed}
          />
        </div>

        {!sidebarCollapsed ? (
          <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
            Preferences
          </div>
        ) : null}

        <nav
          className={cn("space-y-1.5", navigationDisabled && "pointer-events-none opacity-45")}
        >
          {navBottom.map((item) => (
            <SidebarItem
              key={item.label}
              item={item}
              darkMode={darkMode}
              collapsed={sidebarCollapsed}
              expanded={false}
            />
          ))}
        </nav>
      </div>
    </div>
  );

  return (
    <>
      <div
        className={cn(
          "fixed inset-0 z-30 bg-slate-950/55 backdrop-blur-sm transition-opacity duration-300 lg:hidden",
          mobileOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={onCloseMobile}
      />

      <aside
        className={cn(
          "scrollbar-dashboard fixed inset-y-0 left-0 z-40 w-[88vw] max-w-84 overflow-y-auto border-r border-border bg-card transition-transform duration-300 lg:hidden",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
        aria-label="Dashboard navigation"
        aria-hidden={!mobileOpen}
        inert={!mobileOpen}
      >
        <div className="flex items-center justify-end px-5 pt-4">
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-muted text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {sidebarContent}
      </aside>

      <aside
        className={cn(
          "scrollbar-dashboard hidden h-screen shrink-0 overflow-y-auto border-r border-border bg-card transition-all duration-300 lg:block",
          sidebarCollapsed ? "w-24" : "w-75",
        )}
        aria-label="Dashboard navigation"
      >
        {sidebarContent}
      </aside>
    </>
  );
}
