import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const apiBase = process.env.DJANGO_API_BASE ?? process.env.NEXT_PUBLIC_DJANGO_API_BASE;
    if (!apiBase) throw new Error("DJANGO_API_BASE is not configured.");
    const { id } = await params;
    if (!/^\d+$/.test(id)) return NextResponse.json({ message: "Invalid report ID." }, { status: 400 });

    const url = new URL(`/api/reports/${encodeURIComponent(id)}/download/`, apiBase);
    const token = request.nextUrl.searchParams.get("token");
    if (token) url.searchParams.set("token", token);
    const headers = new Headers({ Accept: "text/csv, application/octet-stream, application/json" });
    const authorization = request.headers.get("authorization");
    if (authorization) headers.set("Authorization", authorization);
    const cookie = request.headers.get("cookie");
    if (cookie) headers.set("Cookie", cookie);

    const response = await fetch(url, { headers, cache: "no-store" });
    if (!response.ok) {
      const body = await response.text();
      return new NextResponse(body, {
        status: response.status,
        headers: { "Content-Type": response.headers.get("content-type") ?? "application/json" },
      });
    }
    const outputHeaders = new Headers({
      "Content-Type": response.headers.get("content-type") ?? "application/octet-stream",
      "Cache-Control": "no-store",
    });
    const disposition = response.headers.get("content-disposition");
    if (disposition) outputHeaders.set("Content-Disposition", disposition);
    return new NextResponse(response.body, { status: response.status, headers: outputHeaders });
  } catch {
    return NextResponse.json({ message: "Unable to download the report right now." }, { status: 502 });
  }
}
