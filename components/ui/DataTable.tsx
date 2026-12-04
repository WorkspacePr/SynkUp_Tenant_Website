import type { TableHTMLAttributes } from "react";

import { cn } from "@/utils";

type DataTableProps = TableHTMLAttributes<HTMLTableElement> & {
  darkMode?: boolean;
  minWidthClassName?: string;
};

/** Shared responsive table styling based on the Audience workspace table. */
export function DataTable({
  children,
  className,
  darkMode: _darkMode = false,
  minWidthClassName,
  ...props
}: DataTableProps) {
  void _darkMode;
  return (
    <div className="overflow-x-auto">
      <table
        {...props}
        className={cn(
          "w-full text-left text-sm",
          minWidthClassName,
          "[&_thead]:text-xs [&_thead]:uppercase [&_thead]:tracking-wide",
          "[&_thead]:bg-muted/60 [&_thead]:text-muted-foreground [&_tbody_tr]:border-border [&_tbody_tr:hover]:bg-muted/40",
          "[&_th]:px-5 [&_th]:py-3 [&_th]:font-semibold [&_td]:px-5 [&_td]:py-3.5 [&_tbody_tr]:border-t [&_tbody_tr]:transition-colors",
          className,
        )}
      >
        {children}
      </table>
    </div>
  );
}
