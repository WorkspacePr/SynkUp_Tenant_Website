import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[\w-]{1,100}$/.test(id)) return NextResponse.json({ message: "Invalid invoice ID." }, { status: 400 });
  const base = process.env.DJANGO_API_BASE ?? process.env.NEXT_PUBLIC_DJANGO_API_BASE;
  if (!base) return NextResponse.json({ message: "Billing service is unavailable." }, { status: 502 });
  try {
    const url = new URL(`/api/subscription/invoices/${encodeURIComponent(id)}/download/`, base);
    const headers = new Headers({ Accept: "application/pdf" });
    const authorization = request.headers.get("authorization");
    if (authorization) headers.set("Authorization", authorization);
    const cookie = request.headers.get("cookie");
    if (cookie) headers.set("Cookie", cookie);
    const upstream = await fetch(url, { headers, cache: "no-store", redirect: "manual" });
    if (!upstream.ok) return NextResponse.json({ message: upstream.status === 404 ? "PDF unavailable for this invoice." : "Unable to download this invoice." }, { status: upstream.status });
    if (!upstream.headers.get("content-type")?.toLowerCase().includes("pdf")) return NextResponse.json({ message: "The invoice PDF is unavailable." }, { status: 502 });
    return new NextResponse(upstream.body, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="synkup-invoice-${id}.pdf"`, "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ message: "Billing service is unavailable." }, { status: 502 }); }
}
