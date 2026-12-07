export type DashboardRole = "super" | "unit" | "audience";

export function dashboardDestination(action: string, role: DashboardRole): string | null {
  const section = ({
    "add-user": "users",
    "import-users": "users",
    "view-members": "users",
    "create-unit": "units",
    "create-audience": "audience",
    "create-session": "sessions",
    "view-attendance": "attendance",
    "export-report": "reports",
    "review-issues": "attendance",
    "attendance_record": "attendance",
    invitation: "users",
    report: "reports",
    session: "sessions",
    audience: "audience",
    unit: "units",
  } as Record<string, string>)[action];
  return section ? `/dashboard/${section}?view=${role}` : null;
}
