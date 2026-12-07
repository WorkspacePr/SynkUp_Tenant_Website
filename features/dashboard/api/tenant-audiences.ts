import { formatApiError } from "@/lib/api/errors";
import { getValidOnboardingAccessToken } from "@/lib/auth/tenant-session";
import type { TenantUserListItem } from "./tenant-users";

export type TenantAudience = {
  audience_id: number;
  organization: number;
  name: string;
  audience_type: string;
  unit: number;
  unit_name?: string;
  description: string | null;
  expected_member_count: number | null;
  member_count?: number;
  metadata: Record<string, unknown> | null;
  is_active: boolean;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
  available_actions?: {
    can_edit?: boolean;
    can_archive?: boolean;
    can_manage_members?: boolean;
    can_manage_admins?: boolean;
  };
};

export type TenantAudiencePage = {
  count: number;
  next: string | null;
  previous: string | null;
  results: TenantAudience[];
};

export type TenantAudienceUpsertPayload = {
  name: string;
  audience_type: string;
  unit_id: number;
  description: string | null;
  expected_member_count: number | null;
  initial_member_ids?: number[];
  admin_user_ids?: number[];
};

type AssignmentResponse = {
  assigned?: unknown[];
  already_assigned?: unknown[];
  rejected?: unknown[];
  message?: string;
};

async function authHeaders(json = false) {
  const headers = new Headers({ Accept: "application/json" });
  const token = await getValidOnboardingAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (json) headers.set("Content-Type", "application/json");
  return headers;
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function unwrap(value: unknown): unknown {
  const body = record(value);
  return body && body.data !== undefined ? body.data : value;
}

function normalizeAudience(value: unknown): TenantAudience | null {
  const item = record(value);
  if (!item) return null;
  const unitObject = record(item.unit);
  const id = typeof item.audience_id === "number" ? item.audience_id : typeof item.id === "number" ? item.id : null;
  const unitId = typeof item.unit_id === "number" ? item.unit_id : typeof item.unit === "number" ? item.unit : typeof unitObject?.id === "number" ? unitObject.id : null;
  if (id === null || unitId === null || typeof item.name !== "string") return null;
  return {
    audience_id: id,
    organization: typeof item.organization === "number" ? item.organization : typeof record(item.organization)?.id === "number" ? record(item.organization)!.id as number : 0,
    name: item.name,
    audience_type: typeof item.audience_type === "string" ? item.audience_type : "group",
    unit: unitId,
    unit_name: typeof unitObject?.name === "string" ? unitObject.name : typeof item.unit_name === "string" ? item.unit_name : undefined,
    description: typeof item.description === "string" ? item.description : null,
    expected_member_count: typeof item.expected_member_count === "number" ? item.expected_member_count : null,
    member_count: typeof item.member_count === "number" ? item.member_count : undefined,
    metadata: record(item.metadata),
    is_active: typeof item.is_active === "boolean" ? item.is_active : true,
    is_archived: typeof item.is_archived === "boolean" ? item.is_archived : false,
    created_at: typeof item.created_at === "string" ? item.created_at : "",
    updated_at: typeof item.updated_at === "string" ? item.updated_at : "",
    available_actions: record(item.available_actions) as TenantAudience["available_actions"],
  };
}

function normalizeUserPage(value: unknown) {
  const data = record(unwrap(value));
  const rawResults = Array.isArray(data?.results) ? data.results : Array.isArray(unwrap(value)) ? unwrap(value) as unknown[] : [];
  return {
    count: typeof data?.count === "number" ? data.count : rawResults.length,
    next: typeof data?.next === "string" ? data.next : null,
    previous: typeof data?.previous === "string" ? data.previous : null,
    results: rawResults as TenantUserListItem[],
  };
}

async function request(path: string, options: { method?: string; payload?: unknown } = {}) {
  try {
    const response = await fetch(path, {
      method: options.method ?? "GET",
      headers: await authHeaders(options.payload !== undefined),
      body: options.payload === undefined ? undefined : JSON.stringify(options.payload),
      cache: "no-store",
    });
    const body: unknown = await response.json().catch(() => ({}));
    if (!response.ok) return { success: false as const, status: response.status, message: formatApiError(body, "Unable to complete the audience request.") };
    return { success: true as const, data: unwrap(body) };
  } catch {
    return { success: false as const, status: 0, message: "Unable to connect to the audience service." };
  }
}

function query(params: Record<string, string | number | boolean | undefined>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => { if (value !== undefined && value !== "") search.set(key, String(value)); });
  return search.size ? `?${search}` : "";
}

export async function getTenantAudiences(params: { unit_id?: number; search?: string; page?: number; page_size?: number } = {}) {
  const result = await request(`/api/v1/audiences/${query(params)}`);
  if (!result.success) return result;
  const data = record(result.data);
  const rawResults = Array.isArray(data?.results) ? data.results : Array.isArray(result.data) ? result.data : [];
  return { success: true as const, data: { count: typeof data?.count === "number" ? data.count : rawResults.length, next: typeof data?.next === "string" ? data.next : null, previous: typeof data?.previous === "string" ? data.previous : null, results: rawResults.map(normalizeAudience).filter((audience): audience is TenantAudience => audience !== null) } satisfies TenantAudiencePage };
}

export async function createTenantAudience(payload: TenantAudienceUpsertPayload) {
  const result = await request("/api/v1/audiences/", { method: "POST", payload });
  if (!result.success) return result;
  const audience = normalizeAudience(record(result.data)?.audience ?? result.data);
  return audience ? { success: true as const, data: audience } : { success: false as const, status: 502, message: "The server returned an invalid audience." };
}

export async function updateTenantAudience(audienceId: number, payload: Partial<TenantAudienceUpsertPayload> & { is_archived?: boolean }) {
  const result = await request(`/api/v1/audiences/${audienceId}/`, { method: "PATCH", payload });
  if (!result.success) return result;
  const audience = normalizeAudience(record(result.data)?.audience ?? result.data);
  return audience ? { success: true as const, data: audience } : { success: false as const, status: 502, message: "The server returned an invalid audience." };
}

export const archiveTenantAudience = (audienceId: number) => updateTenantAudience(audienceId, { is_archived: true });

export async function getTenantAudienceMembers(audienceId: number, params: { search?: string; page?: number; page_size?: number } = {}) {
  const result = await request(`/api/v1/audiences/${audienceId}/members/${query(params)}`);
  return result.success ? { success: true as const, data: normalizeUserPage(result.data) } : result;
}

export async function addTenantAudienceMembers(audienceId: number, userIds: number[]) {
  const result = await request(`/api/v1/audiences/${audienceId}/members/`, { method: "POST", payload: { user_ids: userIds } });
  return result.success ? { success: true as const, data: (record(result.data) ?? {}) as AssignmentResponse } : result;
}

export async function getTenantAudienceAdmins(audienceId: number, params: { search?: string; page?: number; page_size?: number } = {}) {
  const result = await request(`/api/v1/audiences/${audienceId}/admins/${query(params)}`);
  return result.success ? { success: true as const, data: normalizeUserPage(result.data) } : result;
}

export async function addTenantAudienceAdmins(audienceId: number, userIds: number[]) {
  const result = await request(`/api/v1/audiences/${audienceId}/admins/`, { method: "POST", payload: { user_ids: userIds } });
  return result.success ? { success: true as const, data: (record(result.data) ?? {}) as AssignmentResponse } : result;
}

export async function getTenantAudienceEligibleUsers(unitId: number, params: { audience_id?: number; assignment_type?: "member" | "admin"; exclude_assigned?: boolean; status?: "active" | "inactive"; search?: string; page?: number; page_size?: number } = {}) {
  const result = await request(`/api/v1/units/${unitId}/audience-eligible-users/${query(params)}`);
  return result.success ? { success: true as const, data: normalizeUserPage(result.data) } : result;
}
