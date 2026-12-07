import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/utils";

type TablePaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  className?: string;
};

export function TablePagination({ page, pageSize, total, onPageChange, className }: TablePaginationProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  const control = "inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40";
  return <nav aria-label="Table pagination" className={cn("flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4 text-sm", className)}>
    <span className="text-muted-foreground">Showing <strong className="font-semibold text-foreground">{start}–{end}</strong> of {total}</span>
    {pages > 1 && <div className="flex items-center gap-2">
      <button type="button" className={control} aria-label="Previous page" disabled={page <= 1} onClick={() => onPageChange(page - 1)}><ChevronLeft className="h-4 w-4" /></button>
      <span className="min-w-20 text-center font-medium text-foreground">{page} of {pages}</span>
      <button type="button" className={control} aria-label="Next page" disabled={page >= pages} onClick={() => onPageChange(page + 1)}><ChevronRight className="h-4 w-4" /></button>
    </div>}
  </nav>;
}
