import { formatApiError } from "@/lib/api/errors";
import { apiEndpoints } from "@/lib/api/endpoints";
import { getValidOnboardingAccessToken } from "@/lib/auth/tenant-session";

export type AudienceDashboardSession = {
  id: string;
  name: string;
  audience_id: number;
  audience_name: string;
  unit_id: number;
  unit_name: string;
  starts_at: string;
  ends_at: string;
  status: string;
  display_status: string;
  expected_count: number;
  present_count: number;
  late_count: number;
  absent_count: number;
  attendance_rate: number;
};

export type AudienceAdminDashboardResponse = {
  generated_at?: string;
  scope: {
    tenant_id: number;
    tenant_name?: string;
    unit_id: number | null;
    unit_name?: string;
    audience_id: number | null;
    audience_name: string | null;
    is_aggregate: boolean;
    accessible_audiences: Array<{ id: number; name: string; unit_id: number; unit_name: string }>;
  };
  summary?: {
    total_members?: number;
    active_sessions?: number;
    upcoming_sessions?: number;
    completed_sessions?: number;
    attendance_rate?: number;
    attention_required_count: number;
  };
  attendance?: {
    present?: number;
    late?: number;
    absent?: number;
    excused?: number;
    total_expected?: number;
    rate?: number;
  };
  session_activity?: {
    active?: number;
    upcoming?: number;
    recent_sessions: Array<AudienceDashboardSession>;
    active_sessions: Array<AudienceDashboardSession>;
    today_sessions: Array<AudienceDashboardSession>;
  };
  attention_required?: Array<{
    id: string;
    type: string;
    severity: string;
    title: string;
    description: string;
    occurred_at: string;
    action_url?: string | null;
  }>;
  recent_activity?: Array<{
    id: string;
    type: string;
    title: string;
    description?: string | null;
    actor_name?: string | null;
    occurred_at: string;
  }>;
};


export async function getAudienceAdminDashboard(audienceId?: number) {
  try {
    const headers = new Headers({ Accept: "application/json" });
    const token = await getValidOnboardingAccessToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const query = audienceId ? `?${new URLSearchParams({ audience_id: String(audienceId) })}` : "";
    const response = await fetch(`${apiEndpoints.tenantAudienceAdminDashboard}${query}`, {
      headers,
      cache: "no-store",
    });
    const raw = await response.text();
    let body: unknown = {};
    try { body = raw ? JSON.parse(raw) : {}; } catch { /* The server returned a non-JSON error. */ }
    if (!response.ok) return {
      success: false as const,
      status: response.status,
      message: formatApiError(body, `Unable to load the Audience Admin dashboard (HTTP ${response.status}).`),
    };
    const envelope = body as { success?: boolean; data?: AudienceAdminDashboardResponse };
    if (!envelope.success || !envelope.data?.scope || (audienceId && envelope.data.scope.audience_id !== audienceId)) {
      return { success: false as const, status: response.status, message: "The server returned an invalid audience dashboard scope." };
    }
    return { success: true as const, data: envelope.data };
  } catch {
    return { success: false as const, status: 0, message: "Unable to load the Audience Admin dashboard right now." };
  }
}
