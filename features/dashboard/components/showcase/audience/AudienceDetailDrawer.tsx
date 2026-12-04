"use client";

import { useMemo, useState } from "react";
import { Archive, CalendarDays, LoaderCircle, Pencil, ShieldCheck, UserPlus, Users, X } from "lucide-react";
import { Select } from "@/components/ui/Select";
import type { TenantAudience } from "@/features/dashboard/api/tenant-audiences";
import type { TenantUserListItem } from "@/features/dashboard/api/tenant-users";
import { cn } from "@/utils";

type Props = {
  darkMode: boolean; audience: TenantAudience; unitName: string;
  members: TenantUserListItem[]; admins: TenantUserListItem[]; availableUsers: TenantUserListItem[];
  loading: boolean; busy: boolean; error: string; canAssignAdmin: boolean;
  onClose: () => void; onEdit: () => void; onArchive: () => void;
  onAddMembers: (userIds: number[]) => Promise<boolean>;
  onAssignAdmin: (userId: number) => Promise<boolean>;
};

const initials = (value: string) => value.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "U";
const formatDate = (value: string) => { const date = new Date(value); return Number.isNaN(date.getTime()) ? "-" : new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(date); };

export function AudienceDetailDrawer(props: Props) {
  const { darkMode, audience, unitName, members, admins, availableUsers, loading, busy, error, canAssignAdmin, onClose, onEdit, onArchive, onAddMembers, onAssignAdmin } = props;
  const [showMembers, setShowMembers] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [selectedMemberIds, setSelectedMemberIds] = useState<number[]>([]);
  const [selectedAdminId, setSelectedAdminId] = useState("");
  const [search, setSearch] = useState("");
  const border = darkMode ? "border-slate-800" : "border-slate-200";
  const muted = darkMode ? "text-slate-400" : "text-slate-500";
  const input = cn("w-full rounded-xl border px-3 py-2.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15", darkMode ? "border-slate-700 bg-slate-800 text-white" : "border-slate-200 bg-white text-slate-900");
  const filteredMembers = useMemo(() => { const term = search.trim().toLowerCase(); return !term ? members : members.filter((user) => `${user.full_name} ${user.email ?? ""}`.toLowerCase().includes(term)); }, [members, search]);
  const adminCandidates = [...availableUsers, ...members]
    .filter((user, index, users) => users.findIndex((candidate) => candidate.id === user.id) === index)
    .filter((user) => user.role !== "super_admin" && user.role !== "unit_admin");

  return <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm" onMouseDown={onClose}>
    <aside className={cn("scrollbar-dashboard ml-auto h-full w-full max-w-[720px] overflow-y-auto border-l shadow-2xl", darkMode ? "border-slate-700 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-950")} onMouseDown={(event) => event.stopPropagation()}>
      <header className={cn("sticky top-0 z-20 flex items-center justify-between border-b px-5 py-4 backdrop-blur-xl sm:px-6", border, darkMode ? "bg-slate-900/95" : "bg-white/95")}><div><div className="text-xs font-bold uppercase tracking-[0.14em] text-primary">Audience profile</div><div className={cn("mt-1 text-sm", muted)}>Members, admins and audience access</div></div><button type="button" onClick={onClose} aria-label="Close audience profile" className={cn("grid h-10 w-10 place-items-center rounded-xl", darkMode ? "bg-slate-800" : "bg-slate-100")}><X className="h-5 w-5" /></button></header>
      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4"><div><div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl font-bold">{audience.name}</h2><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">{audience.is_archived ? "Archived" : audience.is_active ? "Active" : "Inactive"}</span></div><p className={cn("mt-2 text-sm", muted)}>{unitName} · {audience.audience_type.replaceAll("_", " ")}</p><p className={cn("mt-1 flex items-center gap-1.5 text-xs", muted)}><CalendarDays className="h-3.5 w-3.5" />Created {formatDate(audience.created_at)}</p></div><button type="button" onClick={onEdit} className={cn("inline-flex min-h-10 items-center gap-2 rounded-xl border px-3.5 text-sm font-semibold", border)}><Pencil className="h-4 w-4" />Edit details</button></div>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">{[{ label: "Members", value: members.length, icon: Users }, { label: "Expected", value: audience.expected_member_count ?? "-", icon: UserPlus }, { label: "Audience admins", value: admins.length, icon: ShieldCheck }].map(({ label, value, icon: Icon }) => <div key={label} className={cn("rounded-2xl border p-4", border, darkMode ? "bg-slate-800/50" : "bg-slate-50")}><Icon className="h-4 w-4 text-primary" /><div className="mt-3 text-2xl font-bold">{value}</div><div className={cn("mt-1 text-xs", muted)}>{label}</div></div>)}</div>

        <section className={cn("mt-6 rounded-2xl border", border)}><div className={cn("flex flex-wrap items-center justify-between gap-3 border-b p-4", border)}><div><h3 className="font-semibold">Audience admin(s)</h3><p className={cn("mt-1 text-xs", muted)}>Existing users from {unitName}.</p></div>{canAssignAdmin ? <button type="button" onClick={() => setShowAdmin((value) => !value)} className="inline-flex items-center gap-2 rounded-lg border border-primary px-3 py-2 text-xs font-semibold text-primary"><ShieldCheck className="h-4 w-4" />Assign admin</button> : null}</div>
          {showAdmin ? <form className={cn("grid gap-3 border-b p-4", border)} onSubmit={async (event) => { event.preventDefault(); if (selectedAdminId && await onAssignAdmin(Number(selectedAdminId))) { setSelectedAdminId(""); setShowAdmin(false); } }}><Select value={selectedAdminId} onChange={setSelectedAdminId} options={adminCandidates.map((user) => ({ label: `${user.full_name}${user.email ? ` · ${user.email}` : ""}`, value: String(user.id) }))} placeholder="Select a user from this unit" emptyMessage="No eligible users available" variant="compact" darkMode={darkMode} /><button disabled={busy || !selectedAdminId} className="min-h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Assigning." : "Assign audience admin"}</button></form> : null}
          <div className="p-4">{admins.length === 0 ? <p className={cn("py-3 text-center text-sm", muted)}>No audience admin has been assigned yet.</p> : admins.map((admin) => <UserRow key={admin.id} user={admin} muted={muted} border={border} badge="Assigned" />)}</div>
        </section>

        <section className={cn("mt-5 rounded-2xl border", border)}><div className={cn("flex flex-wrap items-center justify-between gap-3 border-b p-4", border)}><div><h3 className="font-semibold">Members</h3><p className={cn("mt-1 text-xs", muted)}>Select existing users from {unitName}.</p></div><button type="button" onClick={() => setShowMembers((value) => !value)} className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white"><UserPlus className="h-4 w-4" />Add members</button></div>
          {showMembers ? <form className={cn("border-b p-4", border)} onSubmit={async (event) => { event.preventDefault(); if (await onAddMembers(selectedMemberIds)) { setSelectedMemberIds([]); setShowMembers(false); } }}><div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2 dark:border-slate-700">{availableUsers.length === 0 ? <p className={cn("py-6 text-center text-sm", muted)}>Every eligible user in this unit is already assigned.</p> : availableUsers.map((user) => { const selected = selectedMemberIds.includes(user.id); return <button key={user.id} type="button" onClick={() => setSelectedMemberIds(selected ? selectedMemberIds.filter((id) => id !== user.id) : [...selectedMemberIds, user.id])} className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left", darkMode ? "hover:bg-slate-800" : "hover:bg-slate-50")}><span className={cn("grid h-5 w-5 place-items-center rounded border", selected && "border-primary bg-primary text-white")}>{selected ? "✓" : ""}</span><span><span className="block text-sm font-semibold">{user.full_name}</span><span className={cn("block text-xs", muted)}>{user.email || user.matric_or_staff_id}</span></span></button>; })}</div><button disabled={busy || selectedMemberIds.length === 0} className="mt-3 min-h-10 w-full rounded-xl bg-primary px-4 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Adding." : `Add ${selectedMemberIds.length || ""} member${selectedMemberIds.length === 1 ? "" : "s"}`}</button></form> : null}
          <div className="p-4"><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search members by name or email" className={input} />{loading ? <div className={cn("flex min-h-40 items-center justify-center gap-3", muted)}><LoaderCircle className="h-5 w-5 animate-spin text-primary" />Loading users.</div> : error ? <p className="py-8 text-center text-sm text-rose-600">{error}</p> : filteredMembers.length === 0 ? <p className={cn("py-8 text-center text-sm", muted)}>No members have been assigned yet.</p> : <div className="mt-3">{filteredMembers.map((user) => <UserRow key={user.id} user={user} muted={muted} border={border} />)}</div>}</div>
        </section>
        {!audience.is_archived ? <button type="button" disabled={busy} onClick={onArchive} className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-rose-200 text-sm font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"><Archive className="h-4 w-4" />Archive audience</button> : null}
      </div>
    </aside>
  </div>;
}

function UserRow({ user, muted, border, badge }: { user: TenantUserListItem; muted: string; border: string; badge?: string }) {
  return <div className={cn("flex items-center gap-3 border-t py-3 first:border-t-0", border)}><div className="grid h-9 w-9 place-items-center rounded-full bg-teal-50 text-xs font-bold text-primary">{initials(user.full_name)}</div><div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">{user.full_name}</div><div className={cn("truncate text-xs", muted)}>{user.email || user.matric_or_staff_id || "No contact details"}</div></div>{badge ? <span className="rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700">{badge}</span> : <div className={cn("text-right text-[11px]", muted)}>Added<br />{formatDate(user.date_added)}</div>}</div>;
}
