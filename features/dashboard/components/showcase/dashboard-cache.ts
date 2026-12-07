import { readTenantLoginContext } from "@/lib/auth/tenant-session";

export function dashboardCacheKey(role: string, scope?: number) {
  const context = readTenantLoginContext();
  return `${context?.organizationId ?? "unknown"}:${context?.userId ?? "unknown"}:${role}:${scope ?? "all"}`;
}
