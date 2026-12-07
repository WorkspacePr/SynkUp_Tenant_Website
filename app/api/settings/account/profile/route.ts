import { NextRequest, NextResponse } from "next/server";
import { proxySettingsRequest } from "../../_proxy";

export async function PATCH(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ message: "Enter your profile details." }, { status: 400 });
  }
  const fields = ["first_name", "last_name"] as const;
  const errors: Record<string, string[]> = {};
  const profile: Partial<Record<typeof fields[number], string>> = {};
  for (const key of Object.keys(body)) {
    if (!fields.includes(key as typeof fields[number])) errors[key] = ["Unknown field."];
  }
  for (const field of fields) {
    if (!(field in body)) continue;
    const value = body[field];
    if (typeof value !== "string" || !value.trim() || value.trim().length > 150) {
      errors[field] = ["Enter a name of up to 150 characters."];
    } else profile[field] = value.trim();
  }
  if (!Object.keys(body).length) errors.non_field_errors = ["At least one name is required."];
  if (Object.keys(errors).length) return NextResponse.json(errors, { status: 400 });
  const sanitizedRequest = new NextRequest(request.url, {
    method: "PATCH",
    headers: request.headers,
    body: JSON.stringify(profile),
  });
  const response = await proxySettingsRequest(sanitizedRequest, "/api/settings/account/profile/", "PATCH");
  if (response.status === 404 || response.status === 405) {
    return NextResponse.json({ message: "Profile editing is not available yet. The profile service needs to be enabled before your changes can be saved." }, { status: 503 });
  }
  return response;
}
