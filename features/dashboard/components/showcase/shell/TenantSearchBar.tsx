"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Command, X } from "lucide-react";
import { searchTenant, type TenantSearchPage, type TenantSearchResult } from "@/features/dashboard/api/tenant-search";
import type { RoleKey } from "../types";

type Props = { role: RoleKey; organizationId?: number; userId?: number; unitId?: number; audienceId?: number; onScopeChange: (value: string) => void; scopeForResult: (item: TenantSearchResult) => string | undefined };
const EMPTY: TenantSearchResult[] = [];

function destination(item: TenantSearchResult, role: RoleKey, unitId?: number, audienceId?: number) {
  const section = ({ user: "users", unit: "units", audience: "audience", session: "sessions" } as const)[item.type];
  if (!section || (role === "audience" && item.type === "unit")) return null;
  const params = new URLSearchParams({ view: role });
  if (item.type === "session") params.set("sessionId", String(item.id));
  if (item.type === "unit") params.set("unitId", String(item.id));
  if (item.type === "audience") params.set("audienceId", String(item.id));
  if (item.type === "user") params.set("userId", String(item.id));
  if (role === "unit" && unitId) params.set("unitId", String(item.unit_id ?? unitId));
  if (role === "audience" && audienceId) params.set("audienceId", String(item.audience_id ?? audienceId));
  return `/dashboard/${section}?${params}`;
}

export function TenantSearchBar({ role, organizationId, userId, unitId, audienceId, onScopeChange, scopeForResult }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [results, setResults] = useState<TenantSearchResult[]>(EMPTY);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [recent, setRecent] = useState<string[]>(() => {
    if (!organizationId || !userId || typeof window === "undefined") return [];
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(`synkup:search:${organizationId}:${userId}`) ?? "[]");
      return Array.isArray(stored) ? stored.filter((entry): entry is string => typeof entry === "string").slice(0, 5) : [];
    } catch { return []; }
  });
  const input = useRef<HTMLInputElement>(null);
  const key = organizationId && userId ? `synkup:search:${organizationId}:${userId}` : null;

  function close() { setOpen(false); setQuery(""); setPage(1); setResults([]); setError(""); setLoading(false); }
  function updateQuery(value: string) { setQuery(value); setPage(1); setResults([]); setError(""); setLoading(Boolean(value.trim())); }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setOpen(true); }
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  useEffect(() => {
    const term = query.trim();
    if (!open || !term) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void searchTenant(term, page, controller.signal).then((response) => {
        if (controller.signal.aborted || !response) return;
        setLoading(false);
        if (!response.success) { setError(response.message); return; }
        const data: TenantSearchPage = response.data;
        setResults(data.results);
        setTotalPages(data.total_pages);
      });
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [open, query, page, role, organizationId, userId]);

  function remember(value: string) {
    if (!key) return;
    const next = [value, ...recent.filter((entry) => entry.toLowerCase() !== value.toLowerCase())].slice(0, 5);
    setRecent(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Storage may be disabled. */ }
  }

  function openResult(item: TenantSearchResult) {
    const href = destination(item, role, unitId, audienceId);
    if (!href) return;
    const scope = scopeForResult(item);
    if (role !== "super" && !scope) { setError("This result is outside your available dashboard scopes."); return; }
    if (scope) onScopeChange(scope);
    remember(query.trim());
    close();
    router.push(href);
  }

  return <>
    <button type="button" onClick={() => setOpen(true)} className="flex min-h-12 w-full items-center gap-3 rounded-2xl bg-slate-100 px-4 text-left text-sm text-slate-600 hover:bg-slate-200/70 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">
      <Search className="h-4 w-4" /><span className="min-w-0 flex-1 truncate">Search users, sessions, audiences{role === "audience" ? "" : ", units"}...</span><Command className="hidden h-4 w-4 md:block" />
    </button>
    {open && <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 px-4 py-12" onClick={close}>
      <div role="dialog" aria-modal="true" aria-label="Search" className="w-full max-w-3xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-950 dark:text-white" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-700"><Search className="h-5 w-5 text-slate-500" /><input ref={input} value={query} onChange={(event) => updateQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { if (results[0]) openResult(results[0]); else if (query.trim()) remember(query.trim()); } }} placeholder="Search users, sessions, audiences..." className="min-w-0 flex-1 bg-transparent text-sm outline-none" /><button type="button" aria-label="Close search" onClick={close}><X className="h-5 w-5" /></button></div>
        <div className="max-h-[65vh] min-h-32 overflow-y-auto p-4" aria-live="polite">
          {!query.trim() ? <div><p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Recent searches</p>{recent.length ? <div className="flex flex-wrap gap-2">{recent.map((term) => <button type="button" key={term} onClick={() => updateQuery(term)} className="rounded-full bg-slate-100 px-3 py-2 text-sm hover:bg-slate-200 dark:bg-slate-800">{term}</button>)}</div> : <p className="text-sm text-slate-500">Search for a user, session, audience, or unit to get started.</p>}</div> : loading ? <p className="text-sm text-slate-500">Searching...</p> : error ? <p role="alert" className="text-sm text-red-600">{error}</p> : results.length ? <div className="space-y-2">{results.map((item) => <button key={`${item.type}:${item.id}`} type="button" onClick={() => openResult(item)} className="block w-full rounded-2xl border border-slate-100 p-4 text-left hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900"><span className="text-xs font-semibold uppercase text-slate-500">{item.type}</span><span className="block font-semibold">{item.title}</span><span className="block text-sm text-slate-500">{item.subtitle}</span></button>)}</div> : <p className="text-sm text-slate-500">No matching results found.</p>}
        </div>
        {!!query.trim() && totalPages > 1 && !error && <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-sm dark:border-slate-700"><button type="button" disabled={page <= 1 || loading} onClick={() => { setLoading(true); setPage(page - 1); }} className="disabled:opacity-40">Previous</button><span>Page {page} of {totalPages}</span><button type="button" disabled={page >= totalPages || loading} onClick={() => { setLoading(true); setPage(page + 1); }} className="disabled:opacity-40">Next</button></div>}
      </div>
    </div>}
  </>;
}
