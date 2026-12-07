import type { HTMLAttributes } from "react";

import { cn } from "@/utils";

type DataTablePanelProps = HTMLAttributes<HTMLDivElement> & {
  darkMode: boolean;
};

/** Shared rounded surface used around data tables and their loading states. */
export function DataTablePanel({
  children,
  className,
  darkMode: _darkMode,
  ...props
}: DataTablePanelProps) {
  void _darkMode;
  return (
    <div
      {...props}
      className={cn(
        "overflow-hidden rounded-2xl border border-border bg-card text-card-foreground",
        className,
      )}
    >
      {children}
    </div>
  );
}
