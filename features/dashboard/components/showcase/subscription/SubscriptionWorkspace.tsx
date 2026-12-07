"use client";

import { DataTable } from "@/components/ui/DataTable";
import { DataTablePanel } from "@/components/ui/DataTablePanel";
import { TablePagination } from "@/components/ui/TablePagination";
import { useEffect, useRef, useState } from "react";
import {
  Check,
  CreditCard,
  Download,
  Rocket,
  ShieldCheck,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  DashboardToast,
  type DashboardToastTone,
} from "@/components/ui/DashboardToast";
import { cn } from "@/utils";
import {
  createPaymentMethodSetup,
  getPaymentMethod,
  getPaymentMethodSetupStatus,
  getSubscriptionInvoices,
  getSubscriptionPlans,
  getTenantSubscription,
  downloadSubscriptionInvoice,
  invoiceId,
  requestBillingCycleChange,
  requestPlanChange,
  startSubscriptionCheckout,
  verifySubscriptionCheckout,
  type PaymentMethod,
  type SubscriptionInvoice,
  type SubscriptionOverview,
  type SubscriptionPlan,
} from "@/features/dashboard/api/tenant-subscription";

import { CompactSelect } from "../cards/ShowcaseParts";
import { UnitsPageHeader } from "../units/sections/UnitsPageHeader";

type ToastNotice = {
  tone: DashboardToastTone;
  title: string;
  description: string;
};
type SubscriptionWorkspaceProps = { darkMode: boolean; expired?: boolean };

const naira = "\u20a6";
const setupStorageKey = "synkup:payment-method-setup-id";
function isPaystackLink(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "paystack.com" || url.hostname.endsWith(".paystack.com")) && !url.username && !url.password;
  } catch { return false; }
}
export function SubscriptionWorkspace({
  darkMode,
  expired = false,
}: SubscriptionWorkspaceProps) {
  const [planPickerMode, setPlanPickerMode] = useState<
    "all" | "upgrade" | null
  >(null);
  const [showPayment, setShowPayment] = useState(false);
  const [setupBusy, setSetupBusy] = useState(false);
  const [setupId, setSetupId] = useState<string | null>(null);
  const [setupUrl, setSetupUrl] = useState<string | null>(null);
  const [setupStatus, setSetupStatus] = useState<"checking" | "pending" | "success" | "failed" | null>(null);
  const setupChecking = useRef(false);
  const [billingCycle, setBillingCycle] = useState<"annual" | "monthly">("monthly");
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [overview, setOverview] = useState<SubscriptionOverview | null>(null);
  const [overviewLoaded, setOverviewLoaded] = useState(false);
  const [catalog, setCatalog] = useState<SubscriptionPlan[]>([]);
  const [invoiceResults, setInvoiceResults] = useState<SubscriptionInvoice[]>(
    [],
  );
  const [invoicePageNumber, setInvoicePageNumber] = useState(1);
  const [invoiceRetryPage, setInvoiceRetryPage] = useState(1);
  const [invoiceCount, setInvoiceCount] = useState(0);
  const [invoicesLoading, setInvoicesLoading] = useState(true);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  const invoiceRequest = useRef(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(
    null,
  );
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const callbackStarted = useRef(false);
  const [paymentReference, setPaymentReference] = useState<string | null>(null);
  const [verification, setVerification] = useState<"verifying" | "success" | "pending" | "failed" | null>(null);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [trialDaysRemaining, setTrialDaysRemaining] = useState<number | null>(null);
  const surface = darkMode
    ? "border-slate-800 bg-slate-900"
    : "border-slate-100 bg-white";
  const cardClass = cn(
    "rounded-[22px] border p-5 shadow-[0_20px_50px_-36px_rgba(15,23,42,0.35)]",
    surface,
  );
  const showToast = (
    tone: DashboardToastTone,
    title: string,
    description: string,
  ) => setToast({ tone, title, description });

  useEffect(() => {
    let active = true;
    async function loadSubscription() {
      const [subscription, planCatalog, invoicePage, payment] =
        await Promise.all([
          getTenantSubscription(),
          getSubscriptionPlans(),
          getSubscriptionInvoices(),
          getPaymentMethod(),
        ]);
      if (!active) return;
      if (subscription.success) {
        setOverview(subscription.data);
        const trialEnd = subscription.data.trial_ends_at ?? subscription.data.renewal_or_expiry_date;
        if (subscription.data.status === "trial" && trialEnd) setTrialDaysRemaining(Math.max(0, Math.ceil((new Date(trialEnd).getTime() - Date.now()) / 86400000)));
        setBillingCycle(subscription.data.billing_cycle);
      } else setOverviewError(subscription.message);
      setOverviewLoaded(true);
      if (planCatalog.success) setCatalog(planCatalog.data.results);
      if (invoicePage.success) {
        setInvoiceResults(invoicePage.data.results);
        setInvoiceCount(invoicePage.data.count);
      } else setInvoiceError(invoicePage.message);
      setInvoicesLoading(false);
      if (payment.success) setPaymentMethod(payment.data.payment_method);
    }
    void loadSubscription();
    return () => {
      active = false;
    };
  }, []);

  async function changeInvoicePage(nextPage: number) {
    const request = ++invoiceRequest.current;
    setInvoiceRetryPage(nextPage);
    setInvoicesLoading(true);
    setInvoiceError(null);
    const result = await getSubscriptionInvoices(nextPage);
    if (request !== invoiceRequest.current) return;
    if (result.success) {
      setInvoiceResults(result.data.results);
      setInvoiceCount(result.data.count);
      setInvoicePageNumber(nextPage);
    } else setInvoiceError(result.message);
    setInvoicesLoading(false);
  }

  async function checkPaymentMethodSetup(id: string) {
    if (setupChecking.current) return;
    setupChecking.current = true;
    setSetupStatus("checking");
    try {
      const result = await getPaymentMethodSetupStatus(id);
      if (!result.success) { setSetupStatus("pending"); showToast("error", "Unable to check card update", result.message); return; }
      setSetupStatus(result.data.status);
      if (result.data.status === "success") {
        const refreshed = await getPaymentMethod();
        if (refreshed.success) setPaymentMethod(refreshed.data.payment_method);
        else showToast("error", "Card confirmed, details unavailable", "Refresh this page to load the confirmed payment method.");
        sessionStorage.removeItem(setupStorageKey);
        setSetupUrl(null);
        window.dispatchEvent(new Event("synkup:subscription-updated"));
      } else if (result.data.status === "failed") {
        sessionStorage.removeItem(setupStorageKey);
        setSetupUrl(null);
      }
    } finally { setupChecking.current = false; }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get("payment_method_setup_id");
    const stored = sessionStorage.getItem(setupStorageKey);
    const id = fromUrl && /^[\w-]{1,120}$/.test(fromUrl) ? fromUrl : stored && /^[\w-]{1,120}$/.test(stored) ? stored : null;
    if (!id) return;
    sessionStorage.setItem(setupStorageKey, id);
    void Promise.resolve().then(() => { setSetupId(id); return checkPaymentMethodSetup(id); });
    if (fromUrl) {
      const clean = new URL(window.location.href);
      clean.searchParams.delete("payment_method_setup_id");
      window.history.replaceState(null, "", clean.pathname + clean.search + clean.hash);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!setupId || setupStatus === "success" || setupStatus === "failed") return;
    const onReturn = () => { if (document.visibilityState === "visible") void checkPaymentMethodSetup(setupId); };
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    const timer = window.setInterval(onReturn, 10000);
    return () => { window.removeEventListener("focus", onReturn); document.removeEventListener("visibilitychange", onReturn); window.clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setupId, setupStatus]);

  async function verify(reference: string) {
    setVerification("verifying");
    const result = await verifySubscriptionCheckout(reference);
    if (!result.success || result.data.status === "failed") {
      setVerification("failed");
      showToast("error", "Payment not confirmed", result.success ? "No successful payment was found for this checkout." : result.message);
      return;
    }
    if (result.data.status === "pending") { setVerification("pending"); return; }
    const refreshed = await Promise.all([getTenantSubscription(), getSubscriptionInvoices(), getPaymentMethod()]);
    if (refreshed[0].success) setOverview(refreshed[0].data);
    if (refreshed[1].success) {
      invoiceRequest.current++;
      setInvoiceResults(refreshed[1].data.results);
      setInvoiceCount(refreshed[1].data.count);
      setInvoicePageNumber(1);
      setInvoiceError(null);
      setInvoicesLoading(false);
    }
    if (refreshed[2].success) setPaymentMethod(refreshed[2].data.payment_method);
    window.dispatchEvent(new Event("synkup:subscription-updated"));
    setVerification("success");
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reference = params.get("reference") || params.get("trxref");
    if (!reference || !/^[a-zA-Z0-9._-]{1,120}$/.test(reference)) return;
    if (callbackStarted.current) return;
    callbackStarted.current = true;
    void Promise.resolve().then(() => { setPaymentReference(reference); return verify(reference); });
    const clean = new URL(window.location.href);
    clean.searchParams.delete("reference");
    clean.searchParams.delete("trxref");
    window.history.replaceState(null, "", clean.pathname + clean.search + clean.hash);
    // The reference is kept only in component state for an explicit retry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeExpired =
    expired ||
    overview?.status === "expired" ||
    overview?.status === "cancelled" || overview?.status === "past_due" || overview?.read_only === true;
  const needsCheckout = overview?.status === "trial" || activeExpired;
  const activePlan = overview?.plan ?? "—";
  const planOrder = ["basic", "pro", "enterprise"];
  const activePlanIndex = planOrder.indexOf(activePlan.toLowerCase());
  const visiblePlans = catalog.filter((plan) =>
    planPickerMode === "upgrade" && activePlanIndex >= 0
      ? planOrder.indexOf(plan.id.toLowerCase()) > activePlanIndex
      : true,
  );
  const showAmount = overview?.status !== "trial" && Boolean(overview?.amount);
  const usedInvoices = invoiceResults.length
    ? invoiceResults.map((invoice) => ({
        date: formatInvoiceDate(invoice.issued_at ?? invoice.created_at),
        amount: formatInvoiceAmount(invoice.amount_due ?? invoice.amount, invoice.currency),
        status: invoice.status,
        id: invoiceId(invoice),
      }))
    : [];

  return (
    <section className="pb-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <UnitsPageHeader
          darkMode={darkMode}
          title="Subscription"
          description="Manage your organization's plan and billing"
        />
        <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-400/10 dark:text-emerald-300">
          <ShieldCheck className="h-4 w-4" /> Secure billing workspace
        </div>
      </div>

      {overviewError ? <div role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Unable to load billing information: {overviewError} <button className="font-semibold underline" onClick={() => window.location.reload()}>Retry</button></div> : null}
      {verification ? <div role="status" aria-live="polite" className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm"><span className="flex-1">{verification === "verifying" ? "Verifying your payment…" : verification === "success" ? "Payment confirmed. Your subscription has been refreshed." : verification === "pending" ? "Payment is still processing. Retry verification shortly." : "Payment could not be confirmed. If charged, retry verification or contact support."}</span>{paymentReference && verification !== "verifying" && verification !== "success" ? <Button variant="outline" onClick={() => void verify(paymentReference)}>Retry verification</Button> : null}</div> : null}
      {activeExpired ? (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-200">
          <span className="font-medium">
            {overview?.status === "past_due" && overview.grace_ends_at && !overview.read_only ? `Payment is overdue. Access continues until ${new Date(overview.grace_ends_at).toLocaleDateString()}.` : overview?.read_only ? "Your workspace is in read-only mode. Renew to restore write access." : "Your subscription needs payment to continue."}
          </span>
          <button
            type="button"
            className="font-bold underline underline-offset-4"
            onClick={() => setPlanPickerMode("all")}
          >
            Renew now
          </button>
        </div>
      ) : null}

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.13fr_1fr]">
        <Card className={cardClass}>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-bold capitalize">{activePlan.replaceAll("_"," ")} Plan</h2>
            <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold capitalize text-primary">{overview?.status?.replaceAll("_", " ") ?? "Loading"}</span>
          </div>
          <div className="mt-7">
            {showAmount ? (
              <>
                <span className="text-3xl font-bold tracking-[-0.04em]">
                  {overview?.currency ?? naira}{overview?.amount}
                </span>
                <span className="ml-2 text-sm text-slate-500 dark:text-slate-400">
                  / {overview?.billing_cycle}
                </span>
              </>
            ) : (
              <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">{overview?.status === "trial" ? "Free trial" : overviewLoaded ? "Billing details unavailable" : "Loading billing details…"}</span>
            )}
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              {!overviewLoaded ? <span className="inline-block h-4 w-52 animate-pulse rounded bg-slate-200 dark:bg-slate-700" aria-label="Loading subscription date" /> : (overview?.status === "trial" ? overview.trial_ends_at ?? overview.renewal_or_expiry_date : overview?.renewal_or_expiry_date)
                ? `${overview?.status === "trial" ? "Trial ends" : overview?.cancel_at_period_end ? "Paid through" : activeExpired ? "Paid through" : "Renews"} ${new Intl.DateTimeFormat("en", { dateStyle: "long" }).format(new Date((overview?.status === "trial" ? overview.trial_ends_at : null) ?? overview!.renewal_or_expiry_date!))}`
                : overview?.status === "trial" ? "Trial end date is not available." : "Renewal date is not available."}
            </p>
            {overview?.status === "trial" && trialDaysRemaining !== null ? <p className="mt-2 text-sm font-semibold text-primary">{trialDaysRemaining} trial days remaining</p> : null}
            {overview?.grace_ends_at && overview.status === "past_due" ? <p className="mt-2 text-sm text-amber-700">Grace period ends {new Date(overview.grace_ends_at).toLocaleDateString()}.</p> : null}
            {overview?.cancel_at_period_end ? <p className="mt-2 text-sm text-amber-700">Renewal is off. Access continues through the paid period.</p> : null}
            {overview?.pending_change ? <p className="mt-2 text-sm text-primary">Scheduled: {overview.pending_change.plan ?? activePlan} {overview.pending_change.billing_cycle ?? ""} from {new Date(overview.pending_change.effective_at).toLocaleDateString()}.</p> : null}
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-3 capitalize">
            {[
              {
                label: "Feature tier",
                value: overview?.feature_tier?.replaceAll("_", " ") ?? "—",
                progress: 100,
              },
              {
                label: "Users",
                value: overview
                  ? `${overview.usage.users.used} / ${overview.usage.users.limit ?? "∞"}`
                  : "—",
                progress: overview?.usage.users.limit
                  ? Math.min(
                      100,
                      (overview.usage.users.used / overview.usage.users.limit) *
                        100,
                    )
                  : 0,
              },
              {
                label: "Units",
                value: overview
                  ? `${overview.usage.units.used} / ${overview.usage.units.limit ?? "∞"}`
                  : "—",
                progress: overview?.usage.units.limit
                  ? Math.min(
                      100,
                      (overview.usage.units.used / overview.usage.units.limit) *
                        100,
                    )
                  : 0,
              },
            ].map((item) => (
              <UsageCard key={item.label} darkMode={darkMode} {...item} />
            ))}
          </div>
          {overview?.entitlements ? <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800"><h3 className="text-sm font-bold">Included features</h3><div className="mt-2 flex flex-wrap gap-2">{Object.entries(overview.entitlements).filter(([, enabled]) => enabled).map(([feature]) => <span key={feature} className="rounded-full bg-primary/10 px-3 py-1 text-xs capitalize text-primary">{feature.replaceAll("_", " ")}</span>)}</div></div> : null}
          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              className="min-h-11 rounded-xl px-5 py-2.5"
              disabled={!overview || checkoutBusy}
              onClick={() => setPlanPickerMode(needsCheckout ? "all" : "upgrade")}
            >
              <Rocket className="h-4 w-4" />{" "}
              {overview?.status === "trial" ? "Start paid plan" : activeExpired ? "Renew subscription" : "Schedule plan change"}
            </Button>
            <Button
              variant="outline"
              className="min-h-11 rounded-xl px-5 py-2.5"
              disabled={!overview || checkoutBusy}
              onClick={() => setPlanPickerMode("all")}
            >
              View All Plans
            </Button>
          </div>
        </Card>

        <div className="grid gap-5">
          <Card className={cardClass}>
            <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500">
              Payment method
            </p>
            <div className="mt-5 flex items-center gap-4">
              {paymentMethod ? <div className="rounded-lg bg-[#1a1f71] px-4 py-3 text-sm font-black tracking-wider text-white">{paymentMethod.brand.toUpperCase()}</div> : null}
              <div>
                <p className="text-sm font-semibold">
                  {paymentMethod
                    ? `${paymentMethod.brand} ending in ${paymentMethod.last4}`
                    : "No payment method"}
                </p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {paymentMethod
                    ? `Expires ${String(paymentMethod.expiry_month).padStart(2, "0")}/${paymentMethod.expiry_year}`
                    : "Add a payment method to renew"}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="mt-5 text-sm font-semibold text-primary"
              onClick={() => { if (setupId && (setupStatus === "pending" || setupStatus === "checking")) void checkPaymentMethodSetup(setupId); else setShowPayment(true); }}
            >
              {setupId && (setupStatus === "pending" || setupStatus === "checking") ? "Check card update" : paymentMethod ? "Update" : "Add payment method"}
            </button>
            {setupId ? <div role="status" className="mt-4 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
              <p className="font-semibold">{setupStatus === "success" ? "Payment method updated" : setupStatus === "failed" ? "Card update was not completed" : setupStatus === "checking" ? "Checking card update…" : "Card update pending"}</p>
              <p className="mt-1 text-slate-600 dark:text-slate-300">{setupStatus === "success" ? "The confirmed payment method is shown above." : setupStatus === "failed" ? "Your previous card remains in place." : "Finish on Paystack, then return to this tab. Your existing card remains in place until confirmed."}</p>
              {(setupStatus === "pending" || setupStatus === "checking") ? <div className="mt-3 flex flex-wrap gap-3"><Button variant="outline" disabled={setupStatus === "checking"} onClick={() => void checkPaymentMethodSetup(setupId)}>Check status</Button>{setupUrl ? <a href={setupUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center text-sm font-semibold text-primary underline">Open Paystack</a> : null}</div> : null}
            </div> : null}
          </Card>
          <Card className={cardClass}>
            <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500">
              Billing cycle
            </p>
            {overview?.status === "active" ? <CompactSelect
              value={overview.billing_cycle}
              onChange={async (value) => {
                const nextCycle = value as "annual" | "monthly";
                if (nextCycle === overview.billing_cycle) return;
                const result = await requestBillingCycleChange(
                  nextCycle,
                );
                if (!result.success) {
                  showToast(
                    "error",
                    "Unable to update billing cycle",
                    result.message,
                  );
                  return;
                }
                setOverview(result.data);
                showToast(
                  "success",
                  "Billing cycle change scheduled",
                  "Your billing cycle will change at the next renewal.",
                );
              }}
              options={[
                { label: "Annual Billing", value: "annual" },
                { label: "Monthly Billing", value: "monthly" },
              ]}
              className="mt-3 w-full"
              buttonClassName="min-h-11 w-full justify-between rounded-xl border px-4 text-sm font-medium shadow-none"
              darkMode={darkMode}
              ariaLabel="Billing cycle"
            /> : <p className="mt-3 text-sm capitalize">{overview?.billing_cycle ?? "No paid billing cycle"}</p>}
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
              {overview?.pending_change
                ? `Change effective ${new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(overview.pending_change.effective_at))}`
                : "No pending billing-cycle change."}
            </p>
          </Card>
        </div>
      </div>

      <DataTablePanel darkMode={darkMode} className="mt-5">
        <div className="px-5 py-5">
          <h2 className="text-xl font-bold">Recent Invoices</h2>
        </div>
        <div className="overflow-x-auto">
          <DataTable darkMode={darkMode} className="min-w-[680px] w-full text-left text-sm">
            <thead
              className={cn(
                "text-[11px] font-bold uppercase tracking-[0.08em]",
                darkMode
                  ? "bg-slate-800 text-slate-300"
                  : "bg-slate-50 text-slate-500",
              )}
            >
              <tr>
                <th className="px-5 py-4">Date</th>
                <th className="px-5 py-4">Amount</th>
                <th className="px-5 py-4">Status</th>
                <th className="px-5 py-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {!invoicesLoading && usedInvoices.map((invoice) => (
                <tr
                  key={invoice.id}
                  className={cn(
                    "border-t",
                    darkMode ? "border-slate-800" : "border-slate-100",
                  )}
                >
                  <td className="px-5 py-4 font-medium">{invoice.date}</td>
                  <td className="px-5 py-4">{invoice.amount}</td>
                  <td className="px-5 py-4">
                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300">
                      {invoice.status}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right">
                    <button
                      type="button"
                      aria-label="Download invoice"
                      onClick={async () => {
                        try {
                          const result = await downloadSubscriptionInvoice(invoice.id);
                          if (!result.success) return showToast("error", "Invoice unavailable", result.message);
                          const url = URL.createObjectURL(result.blob);
                          const link = document.createElement("a");
                          link.href = url;
                          link.download = `synkup-invoice-${invoice.id}.pdf`;
                          link.click();
                          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                        } catch { showToast("error", "Invoice unavailable", "Unable to download this invoice right now."); }
                      }}
                      className="rounded-lg p-2 text-primary hover:bg-primary/10"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {invoicesLoading ? <tr><td colSpan={4} className="px-5 py-10 text-center text-sm text-slate-500">Loading invoices.</td></tr> : null}
              {!invoicesLoading && invoiceError ? <tr><td colSpan={4} className="px-5 py-10 text-center text-sm text-rose-600 dark:text-rose-300"><div role="alert">{invoiceError}</div><Button variant="outline" className="mt-3" onClick={() => void changeInvoicePage(invoiceRetryPage)}>Try again</Button></td></tr> : null}
              {!invoicesLoading && !invoiceError && usedInvoices.length === 0 ? <tr><td colSpan={4} className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">No invoices are available for this tenant.</td></tr> : null}
            </tbody>
          </DataTable>
        </div>
        {!invoicesLoading && !invoiceError && invoiceCount > 0 ? <TablePagination page={invoicePageNumber} pageSize={10} total={invoiceCount} onPageChange={(nextPage) => void changeInvoicePage(nextPage)} /> : null}
      </DataTablePanel>

      {planPickerMode ? (
        <Modal
          darkMode={darkMode}
          title={planPickerMode === "upgrade" ? "Upgrade your plan" : "All plans"}
          onClose={() => setPlanPickerMode(null)}
        >
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {needsCheckout ? "Choose a paid plan and billing cycle. Checkout starts only when you select a paid plan." : "Plan changes are scheduled for the next renewal; there is no immediate charge or proration."}
          </p>
          {needsCheckout ? <CompactSelect value={billingCycle} onChange={(value) => setBillingCycle(value as "monthly" | "annual")} options={[{ label: "Monthly", value: "monthly" }, { label: "Annual", value: "annual" }]} className="mt-4 w-full" buttonClassName="min-h-11 w-full justify-between rounded-xl border px-4" darkMode={darkMode} ariaLabel="Checkout billing cycle" /> : null}
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {visiblePlans.map((plan) => (
              <button
                type="button"
                key={plan.name}
                disabled={checkoutBusy || !overview || (plan.id === overview.plan && !needsCheckout)}
                className={cn(
                  "rounded-xl border p-4 text-left transition hover:border-primary disabled:cursor-not-allowed disabled:opacity-60",
                  plan.name === activePlan
                    ? "border-primary ring-1 ring-primary"
                    : darkMode
                      ? "border-slate-700"
                      : "border-slate-200",
                )}
                onClick={async () => {
                  if (plan.id.toLowerCase() === "enterprise") { showToast("info", "Enterprise enquiries", "Contact the SynkUp team to arrange an Enterprise plan. Self-service checkout is unavailable."); return; }
                  if (needsCheckout) {
                    if (checkoutBusy) return;
                    setCheckoutBusy(true);
                    const checkout = await startSubscriptionCheckout(plan.id, billingCycle);
                    setCheckoutBusy(false);
                    if (!checkout.success) return showToast("error", "Unable to start checkout", checkout.message);
                    let destination: URL;
                    try { destination = new URL(checkout.data.authorization_url); } catch { return showToast("error", "Invalid checkout link", "The payment service returned an unexpected checkout address."); }
                    if (destination.protocol !== "https:" || destination.hostname !== "checkout.paystack.com") return showToast("error", "Invalid checkout link", "The payment service returned an unexpected checkout address.");
                    window.location.assign(destination.href);
                    return;
                  }
                  const result = await requestPlanChange(plan.id);
                  if (!result.success) {
                    showToast(
                      "error",
                      "Unable to schedule plan change",
                      result.message,
                    );
                    return;
                  }
                  setOverview(result.data);
                  setPlanPickerMode(null);
                  showToast(
                    "success",
                    "Plan change scheduled",
                    `${plan.name} will take effect at the next renewal.`,
                  );
                }}
              >
                <p className="font-bold">{plan.name}</p>
                <p className="mt-3 text-xl font-semibold">
                  {plan.id.toLowerCase() === "enterprise" ? "Contact sales" : `${plan.prices.currency}${plan.prices[billingCycle]}`}
                </p>
                {plan.id.toLowerCase() !== "enterprise" ? <p className="mt-1 text-xs text-slate-500">per {billingCycle === "annual" ? "year" : "month"}</p> : null}
                <div className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <p className="flex gap-1.5">
                    <Check className="h-3.5 w-3.5 text-primary" />
                    {`${plan.limits.users ?? "Unlimited"} users`}
                  </p>
                  <p className="flex gap-1.5">
                    <Check className="h-3.5 w-3.5 text-primary" />
                    {`${plan.limits.units ?? "Unlimited"} units`}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </Modal>
      ) : null}
      {showPayment ? (
        <Modal
          darkMode={darkMode}
          title="Update payment method"
          onClose={() => setShowPayment(false)}
        >
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Paystack manages card updates. It may make a small, refunded authorization charge if you add a card. Your current card stays in place until Paystack confirms the replacement.
          </p>
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">When Paystack opens, keep this SynkUp tab available. Return here to check the update status.</p>
          <div className="mt-6 flex justify-end gap-3">
            <Button
              variant="outline"
              className="min-h-11 rounded-xl px-4 py-2"
              onClick={() => setShowPayment(false)}
            >
              Cancel
            </Button>
            <Button
              className="min-h-11 rounded-xl px-4 py-2"
              loading={setupBusy}
              disabled={setupBusy}
              onClick={async () => {
                if (setupBusy) return;
                setSetupBusy(true);
                const result = await createPaymentMethodSetup(
                  `${window.location.origin}/dashboard/subscription`,
                );
                setSetupBusy(false);
                if (!result.success) {
                  showToast(
                    "error",
                    "Unable to start payment setup",
                    result.message,
                  );
                  return;
                }
                if (!/^[\w-]{1,120}$/.test(result.data.setup_id) || !isPaystackLink(result.data.setup_url)) return showToast("error", "Invalid payment setup", "The billing service returned an unexpected setup link.");
                sessionStorage.setItem(setupStorageKey, result.data.setup_id);
                setSetupId(result.data.setup_id);
                setSetupUrl(result.data.setup_url);
                setSetupStatus("pending");
                setShowPayment(false);
              }}
            >
              <CreditCard className="h-4 w-4" /> Create secure update link
            </Button>
          </div>
        </Modal>
      ) : null}
      {toast ? (
        <DashboardToast
          tone={toast.tone}
          title={toast.title}
          description={toast.description}
          onClose={() => setToast(null)}
        />
      ) : null}
    </section>
  );
}

function formatInvoiceDate(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-NG", { dateStyle: "medium" }).format(date);
}

function formatInvoiceAmount(value: string | number | null | undefined, currency?: string) {
  if (value === null || value === undefined || value === "") return "—";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  const code = currency || "NGN";
  try { return new Intl.NumberFormat("en-NG", { style: "currency", currency: code }).format(amount); }
  catch { return `${code} ${amount.toLocaleString("en-NG")}`; }
}

function UsageCard({
  darkMode,
  label,
  value,
  progress,
}: {
  darkMode: boolean;
  label: string;
  value: string;
  progress: number;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border p-4",
        darkMode
          ? "border-slate-800 bg-slate-950/30"
          : "border-slate-100 bg-slate-50",
      )}
    >
      <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500">
        {label}
      </p>
      <p className="mt-2 text-sm font-semibold">{value}</p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
        <div
          className="h-full rounded-full bg-primary"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}
function Modal({
  darkMode,
  title,
  children,
  onClose,
}: {
  darkMode: boolean;
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <Card
        className={cn(
          "w-full max-w-2xl rounded-2xl border p-6 shadow-2xl",
          darkMode
            ? "border-slate-700 bg-slate-900"
            : "border-slate-200 bg-white",
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-2xl font-bold tracking-[-0.03em]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </Card>
    </div>
  );
}
