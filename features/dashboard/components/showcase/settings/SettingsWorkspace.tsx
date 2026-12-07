"use client";

import { useEffect, useRef, useState } from "react";
import { Building2, CheckCircle2, KeyRound, Mail, QrCode, Save, ShieldCheck, UserRound } from "lucide-react";
import { changeTenantPassword, getTenantSettings, requestTenantEmailChange, requestTenantPasswordReset, updateTenantOrganizationSettings, updateTenantProfile, type TenantSettings } from "@/features/dashboard/api/tenant-settings";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DashboardToast, type DashboardToastTone } from "@/components/ui/DashboardToast";
import { Input } from "@/components/ui/Input";
import { readTenantLoginContext, storeTenantLoginContext } from "@/lib/auth/tenant-session";
import type { RoleKey } from "../types";
import { cn } from "@/utils";
import { UnitsPageHeader } from "../units/sections/UnitsPageHeader";
import { dashboardCacheKey } from "../dashboard-cache";

type Notice = { tone: DashboardToastTone; title: string; description: string };
const settingsCache = new Map<string, TenantSettings>();

export function SettingsWorkspace({ darkMode, organizationName, accessRole, onProfileSaved }: { darkMode: boolean; organizationName?: string; accessRole: RoleKey | null; onProfileSaved?: (profile: TenantSettings["current_user"]) => void }) {
  const [settings, setSettings] = useState<TenantSettings | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const canManageOrganization = accessRole === "super";
  const [name, setName] = useState(organizationName || "");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [dialog, setDialog] = useState<"email" | "password" | null>(null);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");
  const surface = darkMode ? "border-slate-800 bg-slate-900" : "border-border bg-card";
  const muted = darkMode ? "text-slate-400" : "text-slate-500";
  const card = cn("rounded-2xl border p-5 shadow-sm", surface);
  const toast = (tone: DashboardToastTone, title: string, description: string) => setNotice({ tone, title, description });

  useEffect(() => {
    let active = true;
    const key = dashboardCacheKey("settings");
    const cached = settingsCache.get(key);
    queueMicrotask(() => {
      if (!active) return;
      if (cached) {
        setSettings(cached);
        setFirstName(cached.current_user.first_name || "");
        setLastName(cached.current_user.last_name || "");
        setName(cached.organization.name);
      }
      setLoadFailed(false);
      setLoadError("");
    });
    void getTenantSettings().then((result) => {
      if (!active) return;
      if (!result.success) {
        setLoadFailed(true);
        setLoadError(result.message);
        return;
      }
      settingsCache.set(key, result.data);
      setSettings(result.data);
      if (!cached) {
        setFirstName(result.data.current_user.first_name || "");
        setLastName(result.data.current_user.last_name || "");
        setName(result.data.organization.name);
      }
    });
    return () => { active = false; };
  }, [reloadKey]);

  async function saveOrganization() { if (!canManageOrganization || !settings || !name.trim() || saving) return; setSaving(true); const result = await updateTenantOrganizationSettings({ name: name.trim() }); setSaving(false); if (!result.success) return toast("error", "Unable to save organisation profile", result.message); const updated = { ...settings, organization: result.data }; settingsCache.set(dashboardCacheKey("settings"), updated); setSettings(updated); toast("success", "Organisation profile saved", "Your workspace details have been updated."); }
  async function submitEmail() {
    if (saving) return;
    const trimmedEmail = newEmail.trim();
    if (!trimmedEmail || !currentPassword) return toast("error", "Details required", "Enter your new email address and current password.");
    if (trimmedEmail.toLowerCase() === settings?.current_user.email.toLowerCase()) return toast("error", "Email unchanged", "Enter a different email address.");
    setSaving(true);
    const result = await requestTenantEmailChange({ new_email: trimmedEmail, current_password: currentPassword });
    setSaving(false);
    if (!result.success) return toast("error", "Unable to request email change", result.message);
    setDialog(null); setNewEmail(""); setCurrentPassword("");
    toast("success", "Email update requested", result.data.message);
  }
  async function submitPassword() {
    if (saving) return;
    if (!currentPassword || !newPassword || !newPasswordConfirm) return toast("error", "Details required", "Complete all password fields.");
    if (newPassword !== newPasswordConfirm) return toast("error", "Passwords do not match", "Enter the same new password in both fields.");
    setSaving(true);
    const result = await changeTenantPassword({ current_password: currentPassword, new_password: newPassword, new_password_confirm: newPasswordConfirm });
    setSaving(false);
    if (!result.success) return toast("error", "Unable to change password", result.message);
    setDialog(null); setCurrentPassword(""); setNewPassword(""); setNewPasswordConfirm("");
    toast("success", "Password changed", result.data.message);
  }
  async function sendReset() {
    if (resetting) return;
    setResetting(true);
    const result = await requestTenantPasswordReset();
    setResetting(false);
    toast(result.success ? "info" : "error", result.success ? "Password reset" : "Unable to send reset link", result.success ? result.data.message : result.message);
  }

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings || profileSaving || !firstName.trim() || !lastName.trim()) return;
    setProfileError(null);
    setProfileSaving(true);
    try {
      const result = await updateTenantProfile({ first_name: firstName.trim(), last_name: lastName.trim() });
      if (!result.success) { setProfileError(result.message); return; }
      const updated = { ...settings, current_user: result.data };
      settingsCache.set(dashboardCacheKey("settings"), updated);
      setSettings(updated);
      setFirstName(result.data.first_name || "");
      setLastName(result.data.last_name || "");
      const context = readTenantLoginContext();
      if (context) storeTenantLoginContext({ ...context, firstName: result.data.first_name, profileName: result.data.full_name?.trim() || [result.data.first_name, result.data.last_name].filter(Boolean).join(" ") });
      onProfileSaved?.(result.data);
      toast("success", "Profile saved", "Your personal details have been updated.");
    } finally { setProfileSaving(false); }
  }

  const email = settings?.current_user.email || "Loading...";
  const primaryEmail = settings?.organization.primary_admin_email || "No primary administrator assigned";
  if (!settings) return <section className="min-w-0 pb-8"><UnitsPageHeader darkMode={darkMode} title="Settings" description="Manage your profile, account security and workspace settings." />{loadFailed ? <Card className={cn(card, "mt-5")}><p className="text-sm text-rose-600">{loadError || "Unable to load settings."}</p><Button size="dashboard" className="mt-4" onClick={() => setReloadKey((value) => value + 1)}>Try again</Button></Card> : <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_360px]" role="status" aria-label="Loading settings"><div className="space-y-5">{[0, 1, 2].map((index) => <Card key={index} className={cn(card, "h-48 animate-pulse bg-muted/40")} />)}</div><div className="space-y-5">{[0, 1].map((index) => <Card key={index} className={cn(card, "h-56 animate-pulse bg-muted/40")} />)}</div></div>}</section>;
  return <section className="min-w-0 pb-6 sm:pb-8"><UnitsPageHeader darkMode={darkMode} title="Settings" description="Manage your profile, account security and workspace settings." /><div className="mt-4 grid min-w-0 gap-4 sm:mt-5 sm:gap-5 xl:grid-cols-[minmax(0,1.25fr)_360px]"><div className="min-w-0 space-y-4 sm:space-y-5"><Card className={cn(card, "p-4 sm:p-5")}><Header icon={<UserRound className="h-5 w-5" />} title="My profile" description="Update your personal details." tone="violet" /><form onSubmit={(event) => void saveProfile(event)} className="mt-5 space-y-4"><div className="grid gap-4 sm:grid-cols-2"><Field label="First name"><Input autoComplete="given-name" maxLength={150} disabled={profileSaving} aria-describedby={profileError ? "profile-error" : undefined} required value={firstName} onChange={(event) => { setFirstName(event.target.value); setProfileError(null); }} /></Field><Field label="Last name"><Input autoComplete="family-name" maxLength={150} disabled={profileSaving} aria-describedby={profileError ? "profile-error" : undefined} required value={lastName} onChange={(event) => { setLastName(event.target.value); setProfileError(null); }} /></Field></div><p className={cn("text-sm", muted)}>Your role and assigned access are managed by your organisation.</p>{profileError ? <p id="profile-error" role="alert" className="text-sm text-red-600 dark:text-red-400">{profileError}</p> : null}<div className="flex justify-end"><Button type="submit" size="dashboard" loading={profileSaving} disabled={!firstName.trim() || !lastName.trim() || (firstName.trim() === (settings.current_user.first_name || "") && lastName.trim() === (settings.current_user.last_name || ""))}>Save profile</Button></div></form></Card>{canManageOrganization ? <Card className={cn(card, "p-4 sm:p-5")}><Header icon={<Building2 className="h-5 w-5" />} title="Organisation profile" description="Keep the workspace name and primary contact current." /><div className="mt-5 grid gap-4 sm:mt-6 sm:grid-cols-2"><Field label="Organisation name"><Input value={name} onChange={(event) => setName(event.target.value)} /></Field><Field label="Primary admin email"><Input type="email" value={primaryEmail} readOnly /></Field></div><div className="mt-5 flex"><Button loading={saving} disabled={!name.trim() || name.trim() === settings.organization.name} className="min-h-11 w-full rounded-xl px-4 py-2.5 sm:ml-auto sm:w-auto sm:px-5" onClick={() => void saveOrganization()}><Save className="h-4 w-4" />Save changes</Button></div></Card> : null}<Card className={cn(card, "p-4 sm:p-5")}><Header icon={<UserRound className="h-5 w-5" />} title="Your account" description="Personal access settings for the signed-in administrator." tone="violet" /><div className={cn("mt-5 divide-y rounded-xl border sm:mt-6", darkMode ? "divide-slate-800 border-slate-800" : "divide-slate-100 border-slate-100")}><SettingRow icon={<Mail className="h-4 w-4" />} title="Email address" description={email} action="Update" onAction={() => setDialog("email")} /><SettingRow icon={<KeyRound className="h-4 w-4" />} title="Password" description="Use a strong, unique password to secure this workspace." action="Change password" onAction={() => setDialog("password")} /></div></Card></div><div className="min-w-0 space-y-4 sm:space-y-5"><Card className={cn(card, "p-4 sm:p-5")}><Header icon={<QrCode className="h-5 w-5" />} title="Attendance policy" description="The pilot uses a fixed, secure attendance flow." tone="emerald" /><div className="mt-5 space-y-3"><PolicyItem title="Dynamic QR only" detail="Each code is session- and tenant-bound, and expires quickly." /><PolicyItem title="Members-only check-in" detail="Only people in the session audience can mark attendance." /><PolicyItem title="Online validation" detail="Active sessions accept one attendance record per eligible user." /></div><p className={cn("mt-5 text-xs leading-5", muted)}>These controls are intentionally fixed for the MVP to keep attendance reliable and auditable.</p></Card><Card className={cn(card, "p-4 sm:p-5")}><Header icon={<ShieldCheck className="h-5 w-5" />} title="Workspace access" description="Access is controlled by roles and audience scope." tone="amber" /><div className={cn("mt-5 rounded-xl border p-4 text-sm", darkMode ? "border-slate-800 bg-slate-950/30" : "border-slate-100 bg-slate-50")}><p className="break-words font-semibold">{settings?.access.effective_role || "Your role"}</p><p className={cn("mt-2 leading-6", muted)}>Super Admins manage the organisation. Unit Admins work within assigned units, and Audience Admins work within assigned audiences.</p></div>{accessRole === "super" || accessRole === "unit" ? <a href="/dashboard/users" className="mt-5 inline-flex text-sm font-semibold text-primary hover:underline">Manage users and audience access</a> : null}{canManageOrganization ? <a href="/dashboard/subscription" className="mt-3 block text-sm font-semibold text-primary hover:underline">Manage subscription and billing</a> : null}</Card></div></div>{notice ? <DashboardToast {...notice} onClose={() => setNotice(null)} /> : null}{dialog ? <Dialog darkMode={darkMode} title={dialog === "email" ? "Update email address" : "Change password"} onClose={() => { if (saving) return; setDialog(null); setCurrentPassword(""); setNewEmail(""); setNewPassword(""); setNewPasswordConfirm(""); }}><p className="text-sm text-slate-500 dark:text-slate-400">{dialog === "email" ? "Weâ€™ll send a verification link before applying the new address." : "Changing your password revokes your other active sessions."}</p>{dialog === "email" ? <><Field label="New email address"><Input type="email" autoComplete="email" value={newEmail} onChange={(event) => setNewEmail(event.target.value)} /></Field><Field label="Current password"><Input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></Field><div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between"><button className="self-start text-sm font-semibold text-primary disabled:opacity-50" disabled={resetting} type="button" onClick={() => void sendReset()}>{resetting ? "Sending reset link..." : "Forgot password?"}</button><Button loading={saving} disabled={!newEmail.trim() || !currentPassword} className="min-h-11 w-full rounded-xl px-4 py-2 sm:w-auto" onClick={() => void submitEmail()}>Request change</Button></div></> : <><Field label="Current password"><Input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></Field><Field label="New password"><Input type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></Field><Field label="Confirm new password"><Input type="password" autoComplete="new-password" value={newPasswordConfirm} onChange={(event) => setNewPasswordConfirm(event.target.value)} /></Field><div className="flex"><Button loading={saving} disabled={!currentPassword || !newPassword || !newPasswordConfirm} className="min-h-11 w-full rounded-xl px-4 py-2 sm:ml-auto sm:w-auto" onClick={() => void submitPassword()}>Change password</Button></div></>}</Dialog> : null}</section>;
}

function Header({ icon, title, description, tone = "primary" }: { icon: React.ReactNode; title: string; description: string; tone?: "primary" | "violet" | "emerald" | "amber" }) { const colors = { primary: "bg-primary/10 text-primary", violet: "bg-violet-500/10 text-violet-600 dark:text-violet-300", emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300", amber: "bg-amber-500/10 text-amber-600 dark:text-amber-300" }; return <div className="flex items-start gap-3"><span className={cn("shrink-0 rounded-xl p-2.5", colors[tone])}>{icon}</span><div className="min-w-0"><h2 className="text-lg font-bold">{title}</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{description}</p></div></div>; }
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block text-sm font-semibold">{label}<span className="mt-2 block">{children}</span></label>; }
function SettingRow({ icon, title, description, action, onAction }: { icon: React.ReactNode; title: string; description: string; action: string; onAction: () => void }) { return <div className="flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center"><span className="text-primary">{icon}</span><div className="min-w-0 flex-1"><p className="font-semibold">{title}</p><p className="mt-0.5 break-words text-sm text-slate-500 dark:text-slate-400">{description}</p></div><button type="button" className="text-sm font-semibold text-primary hover:underline" onClick={onAction}>{action}</button></div>; }
function PolicyItem({ title, detail }: { title: string; detail: string }) { return <div className="flex gap-3"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /><div><p className="text-sm font-semibold">{title}</p><p className="mt-0.5 text-sm leading-5 text-slate-500 dark:text-slate-400">{detail}</p></div></div>; }
function Dialog({ darkMode, title, children, onClose }: { darkMode: boolean; title: string; children: React.ReactNode; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (!panelRef.current?.contains(document.activeElement)) return;
      if (event.key === "Escape") { event.preventDefault(); onCloseRef.current(); return; }
      if (event.key !== "Tab") return;
      const controls = [...(panelRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])') ?? [])];
      if (!controls.length) return;
      if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls[controls.length - 1].focus(); }
      else if (!event.shiftKey && document.activeElement === controls[controls.length - 1]) { event.preventDefault(); controls[0].focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("keydown", onKeyDown); previousFocus?.focus(); };
  }, []);
  return <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/60 p-3 backdrop-blur-sm sm:flex sm:items-center sm:justify-center sm:p-4" role="dialog" aria-modal="true" aria-label={title} onMouseDown={onClose}>
    <div ref={panelRef} className="my-3 w-full max-w-md sm:my-0" onMouseDown={(event) => event.stopPropagation()}><Card className={cn("rounded-2xl border p-4 shadow-2xl sm:p-6", darkMode ? "border-slate-700 bg-slate-900" : "border-slate-200 bg-white")}>
      <div className="flex items-start justify-between gap-4"><h2 className="text-xl font-bold">{title}</h2><Button ref={closeRef} type="button" size="dashboard" variant="ghost" onClick={onClose}>Close</Button></div>
      <div className="mt-5 space-y-4">{children}</div>
    </Card></div>
  </div>;
}
