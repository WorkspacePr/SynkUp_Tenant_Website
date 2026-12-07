import { Card } from "@/components/ui/Card";
import { cn } from "@/utils";

export function DashboardLoadingLayout({ darkMode, label }: { darkMode: boolean; label: string }) {
  const surface = darkMode ? "border-slate-800 bg-slate-900" : "border-border bg-card";
  return <div className="space-y-6 py-4" role="status" aria-label={label}>
    <div className="space-y-3"><div className="h-7 w-64 max-w-full animate-pulse rounded bg-muted" /><div className="h-4 w-80 max-w-full animate-pulse rounded bg-muted" /></div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <Card key={index} className={cn("h-28 rounded-2xl border p-5", surface)}><div className="h-4 w-28 animate-pulse rounded bg-muted" /><div className="mt-5 h-8 w-20 animate-pulse rounded bg-muted" /></Card>)}</div>
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_320px]">{[0, 1].map((index) => <Card key={index} className={cn("h-56 rounded-2xl border p-5", surface)}><div className="h-5 w-40 animate-pulse rounded bg-muted" /><div className="mt-6 h-28 animate-pulse rounded bg-muted/60" /></Card>)}</div>
    <Card className={cn("h-48 rounded-2xl border p-5", surface)}><div className="h-5 w-44 animate-pulse rounded bg-muted" /><div className="mt-5 h-20 animate-pulse rounded bg-muted/60" /></Card>
    <span className="sr-only">{label}</span>
  </div>;
}
