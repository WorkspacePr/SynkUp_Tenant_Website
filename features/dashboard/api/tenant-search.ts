import { apiEndpoints } from "@/lib/api/endpoints";
import { formatApiError } from "@/lib/api/errors";
import { getValidOnboardingAccessToken } from "@/lib/auth/tenant-session";

export type TenantSearchResult = {
  type: "user" | "unit" | "audience" | "session";
  id: string | number;
  title: string;
  subtitle: string;
  unit_id: number | null;
  audience_id: number | null;
  status: string | null;
  route: string;
};

export type TenantSearchPage = {
  results: TenantSearchResult[];
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
};

export async function searchTenant(query: string, page = 1, signal?: AbortSignal) {
  try {
    const token = await getValidOnboardingAccessToken();
    if (!token) return { success: false as const, message: "Please sign in to search." };
    const params = new URLSearchParams({ q: query, page: String(page), page_size: "10" });
    const response = await fetch(`${apiEndpoints.tenantSearch}?${params}`, {
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal,
    });
    const body: unknown = await response.json();
    if (!response.ok) return { success: false as const, message: formatApiError(body, "Unable to search right now.") };
    const envelope = body as { success?: boolean; data?: TenantSearchPage };
    if (!envelope.success || !Array.isArray(envelope.data?.results)) {
      return { success: false as const, message: "The search response was invalid." };
    }
    return { success: true as const, data: envelope.data };
  } catch {
    if (signal?.aborted) return null;
    return { success: false as const, message: "Unable to search right now." };
  }
}
