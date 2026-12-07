export function DashboardFreshness({ generatedAt, refreshing }: { generatedAt?: string; refreshing: boolean }) {
  const date = generatedAt ? new Date(generatedAt) : null;
  const validDate = date && !Number.isNaN(date.getTime());
  const label = validDate
    ? `Updated ${new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short" }).format(date)}`
    : "Dashboard data loaded";

  return <p role="status" className="text-xs text-muted-foreground">
    {refreshing ? "Checking for updates · " : ""}{label}
  </p>;
}
