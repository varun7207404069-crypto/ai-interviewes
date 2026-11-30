'use client';
import React, { useState, useEffect } from 'react';

import { Zap, TrendingUp, BarChart2, RefreshCw, CheckCircle2, Mic, FileText, ClipboardList, Download, Star, Loader2 } from 'lucide-react';
import PageMasthead from '@/components/ui/PageMasthead';

// ─── Types ───────────────────────────────────────────────────────────────────

interface Plan {
  id: string;
  name: string;
  tier: string;
  monthlyCredits: number;
  price: number;
  billingCycle: 'monthly' | 'annual';
  renewalDate: string;
  features: string[];
  limits: {
    aiInterviews: number;
    assessments: number;
    resumeAnalysis: number;
    candidates: number;
    recruiters: number;
    institutions: number;
  };
}

interface CreditUsage {
  feature: string;
  icon: React.ReactNode;
  color: string;
  used: number;
  costPerOp: number;
  totalCost: number;
  trend: number;
}

interface TopUpPackage {
  id: string;
  credits: number;
  price: number;
  bonus: number;
  popular?: boolean;
}

// ─── Empty plan when no subscription row exists ───────────────────────────────

const EMPTY_PLAN: Plan = {
  id: '',
  name: 'No plan',
  tier: 'Basic',
  monthlyCredits: 0,
  price: 0,
  billingCycle: 'monthly',
  renewalDate: '',
  features: [],
  limits: {
    aiInterviews: 0,
    assessments: 0,
    resumeAnalysis: 0,
    candidates: 0,
    recruiters: 0,
    institutions: 0,
  },
};

const topUpPackages: TopUpPackage[] = [
  { id: 'tp1', credits: 5_000, price: 149, bonus: 0 },
  { id: 'tp2', credits: 15_000, price: 399, bonus: 1_500, popular: true },
  { id: 'tp3', credits: 50_000, price: 1199, bonus: 7_500 },
  { id: 'tp4', credits: 100_000, price: 1999, bonus: 20_000 },
];

const allPlans = [
  {
    tier: 'Starter',
    price: 999,
    credits: 10_000,
    infraReserve: '~$175/mo',
    color: 'border-primary/25',
    badge: 'bg-primary-soft text-primary-deep',
    features: [
      '100 AI Interactions/mo',
      '30 Voice Minutes/mo (AI voice)',
      '500 Emails/mo',
      '5 GB Storage',
      '5 Resume ATS Checks',
      '1 data integration, 1 scheduling',
      'Overage: ₹15/AI · ₹2/voice min',
    ],
  },
  {
    tier: 'Professional',
    price: 2_499,
    credits: 50_000,
    infraReserve: '~$350/mo',
    color: 'border-primary/45',
    badge: 'bg-primary-soft text-primary-deep',
    features: [
      '500 AI Interactions/mo',
      '300 Voice Minutes/mo (AI voice)',
      '5,000 Emails/mo',
      '25 GB Storage',
      'Unlimited Resume ATS Checks',
      'Multiple data + scheduling integrations',
      'Overage: ₹12/AI · ₹1.5/voice min',
    ],
  },
  {
    tier: 'Business',
    price: 4_999,
    credits: 200_000,
    infraReserve: '~$600/mo',
    color: 'border-amber-400',
    badge: 'bg-amber-50 text-amber-700',
    features: [
      '2,000+ AI Interactions/mo',
      '1,000+ Voice Minutes/mo (AI voice)',
      '25,000+ Emails/mo',
      '100 GB Storage',
      'Unlimited Resume ATS Checks',
      'Unlimited data + scheduling integrations',
      'Overage: ₹10/AI · ₹1/voice min',
    ],
  },
];

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatCard({ label, value, sub, icon, color }: { label: string; value: string; sub?: string; icon: React.ReactNode; color: string }) {
  return (
    <div className="bg-card rounded-xl border border-border p-5 flex items-start gap-4 shadow-sm">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${color}`}>
        {icon}
      </div>
      <div>
        <p className="text-xs text-muted-foreground font-500 mb-0.5">{label}</p>
        <p className="text-xl font-700 text-foreground leading-tight">{value}</p>
        {sub && <p className="text-xs text-ink-3 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

function CreditMeter({ used, total }: { used: number; total: number }) {
  const pct = Math.min(100, Math.round((used / total) * 100));
  const color = pct >= 90 ? 'bg-rose-500' : pct >= 70 ? 'bg-amber-500' : 'bg-primary';
  return (
    <div className="w-full">
      <div className="flex justify-between text-xs text-muted-foreground mb-1.5">
        <span>{used.toLocaleString()} used</span>
        <span>{total.toLocaleString()} total</span>
      </div>
      <div className="h-2.5 bg-muted rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="text-right text-xs text-ink-3 mt-1">{pct}% consumed</p>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function SubscriptionContent() {
  const [topUpQty, setTopUpQty] = useState<string | null>(null);
  const [confirmTopUp, setConfirmTopUp] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [switchingPlan, setSwitchingPlan] = useState<string | null>(null);
  const [purchasingTopUp, setPurchasingTopUp] = useState(false);
  const [activePlan, setActivePlan] = useState<Plan>(EMPTY_PLAN);
  const [creditsUsed, setCreditsUsed] = useState(0);
  const [usageBreakdown, setUsageBreakdown] = useState<CreditUsage[]>([]);
  const [hasSubscription, setHasSubscription] = useState(false);

  const fetchSubscription = async () => {
    setLoadError(null);
    try {
      const res = await fetch('/api/subscription');
      if (!res.ok) throw new Error(`Failed to load subscription (${res.status})`);
      const json = await res.json();
      const sub = json?.data?.subscription;
      const usage = json?.data?.usage ?? [];

      if (sub) {
        const total = Number(sub.credits_total) || 0;
        const remaining = Number(sub.credits_remaining ?? total) || 0;
        const plan: Plan = {
          id: sub.id || '',
          name: sub.plan_name || 'Starter Plan',
          tier: sub.tier || 'Starter',
          monthlyCredits: total,
          price: Number(sub.price) || 0,
          billingCycle: sub.billing_cycle === 'annual' ? 'annual' : 'monthly',
          renewalDate: sub.renewal_date || '',
          features: Array.isArray(sub.features) && sub.features.length > 0 ? sub.features : [
            '100 AI Interactions/mo',
            '30 Voice Minutes/mo (AI voice)',
            '500 Emails/mo',
            '5 GB Storage',
            '5 Resume ATS Checks',
          ],
          limits: sub.limits || EMPTY_PLAN.limits,
        };
        const used = Math.max(0, total - remaining);
        setActivePlan(plan);
        setCreditsUsed(used);
        setHasSubscription(true);
      } else {
        setActivePlan(EMPTY_PLAN);
        setCreditsUsed(0);
        setHasSubscription(false);
      }

      if (Array.isArray(usage) && usage.length > 0) {
        const featureMap: Record<string, { used: number; cost: number }> = {};
        usage.forEach((u: any) => {
          const f = u.feature || 'Other';
          if (!featureMap[f]) featureMap[f] = { used: 0, cost: 0 };
          featureMap[f].used += 1;
          featureMap[f].cost += u.credits_used || 0;
        });

        const breakdown: CreditUsage[] = Object.entries(featureMap).map(([feature, data]) => ({
          feature,
          icon: feature.toLowerCase().includes('interview') ? <Mic size={16} /> : feature.toLowerCase().includes('assess') ? <ClipboardList size={16} /> : <FileText size={16} />,
          color: feature.toLowerCase().includes('interview') ? 'bg-primary' : feature.toLowerCase().includes('assess') ? 'bg-primary' : 'bg-amber-500',
          used: data.used,
          costPerOp: data.used > 0 ? Math.round(data.cost / data.used) : 1,
          totalCost: data.cost,
          trend: 0,
        }));
        setUsageBreakdown(breakdown);
      } else {
        setUsageBreakdown([]);
      }
    } catch (err: any) {
      setActivePlan(EMPTY_PLAN);
      setCreditsUsed(0);
      setUsageBreakdown([]);
      setHasSubscription(false);
      setLoadError(err?.message || 'Failed to load subscription');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubscription();
  }, []);

  const handleExportInvoice = () => {
    const invoiceId = `INV-${Date.now().toString().slice(-6)}`;
    const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    const content = `=====================================================
AI SMART INTERVIEWER - SUBSCRIPTION INVOICE
=====================================================
Invoice ID:       ${invoiceId}
Date:             ${date}
Customer:         ${activePlan.name} Account
Status:           PAID

SUBSCRIPTION DETAILS
-----------------------------------------------------
Plan Name:        ${activePlan.name}
Tier:             ${activePlan.tier}
Billing Cycle:    ${activePlan.billingCycle.toUpperCase()}
Monthly Quota:    ${activePlan.monthlyCredits.toLocaleString()} Credits
Price:            ₹${activePlan.price.toLocaleString()}

PAYMENT SUMMARY
-----------------------------------------------------
Subtotal:         ₹${activePlan.price.toLocaleString()}
Tax (GST 18%):    ₹${Math.round(activePlan.price * 0.18).toLocaleString()}
Total Amount:     ₹${Math.round(activePlan.price * 1.18).toLocaleString()}

Thank you for choosing AI Smart Interviewer!
For support: support@aismartinterviewer.com
=====================================================`;
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Invoice-${activePlan.name.replace(/\s+/g, '_')}-${invoiceId}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setSuccessMsg('Invoice downloaded successfully!');
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  const handleManagePlan = () => {
    const el = document.getElementById('available-plans');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    } else {
      fetchSubscription();
    }
  };

  const handleSwitchPlan = async (tier: string) => {
    setSwitchingPlan(tier);
    setLoadError(null);
    try {
      const res = await fetch('/api/subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'switch_plan', tier }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to switch plan');
      await fetchSubscription();
      setSuccessMsg(`Successfully switched to ${tier} Plan!`);
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setLoadError(err?.message || 'Failed to switch plan');
    } finally {
      setSwitchingPlan(null);
    }
  };

  const handlePurchaseTopUp = async () => {
    if (!selectedPkg) return;
    setPurchasingTopUp(true);
    setLoadError(null);
    try {
      const creditsToAdd = selectedPkg.credits + (selectedPkg.bonus || 0);
      const res = await fetch('/api/subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'topup', credits: creditsToAdd, package_id: selectedPkg.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to purchase top-up');
      await fetchSubscription();
      setTopUpQty(null);
      setConfirmTopUp(false);
      setSuccessMsg(`Successfully added ${creditsToAdd.toLocaleString()} credits to your balance!`);
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setLoadError(err?.message || 'Failed to purchase credits');
    } finally {
      setPurchasingTopUp(false);
    }
  };

  const creditsRemaining = Math.max(0, activePlan.monthlyCredits - creditsUsed);
  const usagePct = activePlan.monthlyCredits > 0
    ? Math.round((creditsUsed / activePlan.monthlyCredits) * 100)
    : 0;
  const selectedPkg = topUpPackages.find((p) => p.id === topUpQty);
  const renewalLabel = activePlan.renewalDate
    ? activePlan.renewalDate.slice(0, 7)
    : '—';

  return (
    <div className="space-y-7">
      <PageMasthead
        title="Subscription and credits"
        description="Your plan, how many credits you have left, and where they have gone."
        actions={
          <>
            <button onClick={handleExportInvoice} className="btn btn-quiet">
              <Download size={15} /> Export invoice
            </button>
            <button onClick={handleManagePlan} className="btn btn-primary">
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Manage plan
            </button>
          </>
        }
      />

      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-600" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-700 hover:text-emerald-900 font-semibold text-xs">Dismiss</button>
        </div>
      )}

      {loadError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {loadError}. Showing empty subscription state — no sample plan data.
        </div>
      )}

      {/* ── KPI Row ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Active Plan"
          value={loading ? '—' : (hasSubscription ? activePlan.name : 'None')}
          sub={hasSubscription
            ? `${activePlan.billingCycle === 'annual' ? 'Annual' : 'Monthly'} · renews ${renewalLabel}`
            : 'No subscription on file'}
          icon={<Star size={18} />}
          color="bg-primary-soft text-primary"
        />
        <StatCard
          label="Monthly Credits"
          value={loading ? '—' : activePlan.monthlyCredits.toLocaleString()}
          sub={hasSubscription ? 'From your subscription' : 'No quota yet'}
          icon={<Zap size={18} />}
          color="bg-amber-50 text-amber-600"
        />
        <StatCard
          label="Credits Remaining"
          value={loading ? '—' : creditsRemaining.toLocaleString()}
          sub={activePlan.monthlyCredits > 0 ? `${100 - usagePct}% of monthly quota` : '—'}
          icon={<TrendingUp size={18} />}
          color="bg-primary-soft text-primary"
        />
        <StatCard
          label="Credits Used"
          value={loading ? '—' : creditsUsed.toLocaleString()}
          sub="This billing cycle"
          icon={<BarChart2 size={18} />}
          color="bg-sky-50 text-sky-600"
        />
      </div>

      {/* ── Active Plan Card + Credit Meter ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Plan details */}
        <div className="lg:col-span-2 bg-card rounded-xl border border-border shadow-sm p-6">
          {!hasSubscription && !loading ? (
            <div className="py-10 text-center">
              <p className="text-sm font-600 text-foreground">No active subscription</p>
              <p className="text-xs text-muted-foreground mt-1">Choose a plan below or open Billing to subscribe.</p>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between flex-wrap gap-3 mb-5">
                <div>
                  <span className={`text-xs font-700 px-2.5 py-1 rounded-full ${activePlan.tier === 'Enterprise' ? 'bg-primary-soft text-primary-deep' : activePlan.tier === 'Pro' ? 'bg-primary-soft text-primary-deep' : 'bg-muted text-ink-2'}`}>
                    {activePlan.tier}
                  </span>
                  <h2 className="text-lg font-700 text-foreground mt-2">{activePlan.name} Plan</h2>
                  <p className="text-sm text-muted-foreground">
                    {activePlan.price > 0 ? `$${activePlan.price}/mo · ${activePlan.billingCycle}` : '—'}
                  </p>
                </div>
                {hasSubscription && (
                  <div className="flex items-center gap-1.5 text-xs font-600 text-emerald-600 bg-emerald-50 border border-emerald-100 rounded-full px-3 py-1">
                    <CheckCircle2 size={12} /> Active
                  </div>
                )}
              </div>
              <CreditMeter used={creditsUsed} total={Math.max(activePlan.monthlyCredits, 1)} />
              {activePlan.features.length > 0 ? (
                <div className="mt-5 grid grid-cols-2 gap-3">
                  {activePlan.features.slice(0, 6).map((f) => (
                    <div key={f} className="flex items-center gap-2 text-xs text-ink-2">
                      <CheckCircle2 size={12} className="text-primary shrink-0" />
                      {f}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-5 text-xs text-ink-3">No feature list on this subscription record.</p>
              )}
            </>
          )}
        </div>

        {/* Usage breakdown */}
        <div className="bg-card rounded-xl border border-border shadow-sm p-5">
          <h3 className="text-sm font-700 text-foreground mb-4">Usage Breakdown</h3>
          {usageBreakdown.length === 0 ? (
            <p className="text-xs text-ink-3 py-8 text-center">No credit usage recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {usageBreakdown.map((item) => (
                <div key={item.feature} className="flex items-center gap-3">
                  <div className={`w-7 h-7 rounded-lg ${item.color} bg-opacity-10 flex items-center justify-center shrink-0`}>
                    {item.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-600 text-ink-2 truncate">{item.feature}</span>
                      <span className="text-xs font-700 text-foreground ml-2">{item.used.toLocaleString()}</span>
                    </div>
                    <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${item.color}`} style={{ width: `${Math.min(100, (item.totalCost / Math.max(1, creditsUsed)) * 100)}%` }} />
                    </div>
                  </div>
                  <span className={`text-[10px] font-600 ${item.trend > 0 ? 'text-emerald-600' : item.trend < 0 ? 'text-rose-500' : 'text-ink-3'}`}>
                    {item.trend > 0 ? `+${item.trend}%` : item.trend < 0 ? `${item.trend}%` : '—'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Top-Up Packages ── */}
      <div>
        <h2 className="text-base font-700 text-foreground mb-4">Top-Up Packages</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {topUpPackages.map((pkg) => (
            <div
              key={pkg.id}
              onClick={() => setTopUpQty(pkg.id)}
              className={`relative bg-card rounded-xl border-2 p-5 cursor-pointer transition-all hover:shadow-md ${topUpQty === pkg.id ? 'border-primary ring-2 ring-primary/20' : 'border-border'}`}
            >
              {pkg.popular && (
                <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 text-[10px] font-700 bg-primary text-white px-2.5 py-0.5 rounded-full">Most Popular</span>
              )}
              <p className="text-xl font-800 text-foreground">{pkg.credits.toLocaleString()}</p>
              <p className="text-xs text-muted-foreground mb-3">credits</p>
              {pkg.bonus > 0 && (
                <p className="text-[10px] font-700 text-emerald-600 bg-emerald-50 rounded-full px-2 py-0.5 inline-block mb-2">+{pkg.bonus.toLocaleString()} bonus</p>
              )}
              <p className="text-lg font-700 text-foreground">${pkg.price}</p>
            </div>
          ))}
        </div>
        {topUpQty && (
          <div className="mt-4 flex items-center gap-3">
            <button
              onClick={() => setConfirmTopUp(true)}
              className="flex items-center gap-2 px-5 py-2.5 bg-primary text-white text-sm font-600 rounded-xl hover:bg-primary-deep transition-colors"
            >
              <Zap size={15} />
              Purchase {selectedPkg?.credits.toLocaleString()} Credits for ${selectedPkg?.price}
            </button>
            <button onClick={() => setTopUpQty(null)} className="text-sm text-muted-foreground hover:text-ink-2">Cancel</button>
          </div>
        )}
      </div>

      {/* ── Top-Up Modal ── */}
      {confirmTopUp && selectedPkg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-card border border-border rounded-2xl p-6 max-w-sm w-full shadow-xl">
            <h3 className="text-base font-700 text-foreground mb-2">Confirm Credit Purchase</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Add <strong className="text-foreground">{(selectedPkg.credits + (selectedPkg.bonus || 0)).toLocaleString()} credits</strong> to your balance for <strong className="text-foreground">${selectedPkg.price}</strong>?
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                onClick={() => setConfirmTopUp(false)}
                className="px-4 py-2 text-sm text-muted-foreground hover:text-foreground"
              >
                Cancel
              </button>
              <button
                onClick={handlePurchaseTopUp}
                disabled={purchasingTopUp}
                className="px-4 py-2 bg-primary text-white text-sm font-600 rounded-xl hover:bg-primary-deep flex items-center gap-2"
              >
                {purchasingTopUp && <Loader2 size={14} className="animate-spin" />}
                {purchasingTopUp ? 'Purchasing…' : 'Confirm & Purchase'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Plan Comparison ── */}
      <div id="available-plans">
        <h2 className="text-base font-700 text-foreground mb-4">Available Plans</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {allPlans.map((plan) => {
            const isCurrent = hasSubscription && (
              activePlan.name.toLowerCase().includes(plan.tier.toLowerCase()) ||
              activePlan.tier.toLowerCase() === plan.tier.toLowerCase() ||
              (plan.tier === 'Business' && activePlan.tier === 'Enterprise')
            );
            return (
            <div key={plan.tier} className={`bg-card rounded-xl border-2 ${plan.color} p-5 ${isCurrent ? 'ring-2 ring-amber-300' : ''}`}>
              <div className="flex items-center justify-between mb-2">
                <span className={`text-xs font-700 px-2.5 py-1 rounded-full ${plan.badge}`}>{plan.tier}</span>
                {isCurrent && <span className="text-[10px] font-700 text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">Current</span>}
              </div>
              <p className="text-2xl font-800 text-foreground">₹{plan.price.toLocaleString()}<span className="text-sm font-500 text-muted-foreground">/mo</span></p>
              <p className="text-xs text-muted-foreground mb-1">{plan.credits.toLocaleString()} credits/month</p>
              <p className="text-[10px] font-600 text-ink-3 bg-muted rounded-full px-2 py-0.5 inline-block mb-3">{plan.infraReserve} infra reserve</p>
              <div className="space-y-1.5">
                {plan.features.map((f) => (
                  <div key={f} className="flex items-center gap-2 text-xs text-ink-2">
                    <CheckCircle2 size={11} className="text-primary shrink-0" />
                    {f}
                  </div>
                ))}
              </div>
              {!isCurrent && (
                <button
                  onClick={() => handleSwitchPlan(plan.tier)}
                  disabled={switchingPlan === plan.tier}
                  className="mt-4 w-full py-2 text-sm font-600 text-primary border border-primary/30 rounded-xl hover:bg-primary-soft transition-colors flex items-center justify-center gap-2"
                >
                  {switchingPlan === plan.tier && <Loader2 size={14} className="animate-spin" />}
                  {switchingPlan === plan.tier ? 'Switching…' : `Switch to ${plan.tier}`}
                </button>
              )}
            </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

