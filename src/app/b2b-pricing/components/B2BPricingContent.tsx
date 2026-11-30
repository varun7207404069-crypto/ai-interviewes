'use client';
import React, { useState } from 'react';
import { Check, Zap, Crown, Building2, ChevronDown, ChevronUp, Minus, Plus, Shield, Headphones, Globe, AlertCircle, Coins, X, Info, Loader2, BarChart3 } from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import { csrfHeaders } from '@/lib/api/apiClient';
import { CREDIT_COSTS } from '@/lib/billing/creditCosts';

interface B2BPlan {
  id: string;
  name: string;
  tagline: string;
  infraReserve: string;
  monthlyPerSeat: number;
  annualPerSeat: number;
  minSeats: number;
  maxSeats: number | null;
  // Credit allowances
  sessionCredits: number;
  aiInteractionCredits: number;
  voiceMinutes: number | 'Unlimited';
  emailsPerMonth: number | 'Unlimited';
  storage: string;
  // Overage
  overageCreditRate: string;
  overageVoice: string;
  // Style
  color: string;
  gradient: string;
  borderColor: string;
  icon: React.ReactNode;
  popular?: boolean;
  features: string[];
  seatLabel: string;
  sla: string;
  supportSla: string;
}

// ─── Credit Consumption Rules (must match src/lib/billing/creditCosts.ts) ─────
interface CreditRule {
  action: string;
  credits: number;
  icon: string;
  note?: string;
}

const CREDIT_RULES: CreditRule[] = [
  { action: '20-min AI interview session', credits: CREDIT_COSTS.mockInterview20, icon: '' },
  { action: '30-min AI interview session', credits: CREDIT_COSTS.mockInterview30, icon: '' },
  { action: '45-min AI interview session', credits: CREDIT_COSTS.mockInterview45, icon: '' },
  { action: '60-min AI interview session', credits: CREDIT_COSTS.mockInterview60, icon: '' },
  { action: 'AI interview (generic)', credits: CREDIT_COSTS.aiInterview, icon: '' },
  { action: 'LSRW session', credits: CREDIT_COSTS.lsrwSession, icon: '' },
  { action: 'Coding assessment', credits: CREDIT_COSTS.codingAssessment, icon: '' },
  { action: 'Resume ATS check', credits: CREDIT_COSTS.atsScoring, icon: '' },
  { action: 'Resume analysis', credits: CREDIT_COSTS.resumeAnalysis, icon: '' },
  { action: 'Premium assessment', credits: CREDIT_COSTS.premiumAssessment, icon: '' },
];

const b2bPlans: B2BPlan[] = [
  {
    id: 'recruiter-starter',
    name: 'Recruiter Starter',
    tagline: 'For small teams hiring 1–10 roles/month',
    infraReserve: '~$175/mo infrastructure reserve',
    monthlyPerSeat: 2999,
    annualPerSeat: 2399,
    minSeats: 1,
    maxSeats: 5,
    sessionCredits: 500,
    aiInteractionCredits: 500,
    voiceMinutes: 30,
    emailsPerMonth: 500,
    storage: '10 GB',
    overageCreditRate: '₹5/credit',
    overageVoice: '₹2/extra voice min',
    color: 'text-sky-400',
    gradient: 'from-sky-500/20 to-cyan-500/10',
    borderColor: 'border-sky-500/40',
    icon: <Zap size={22} className="text-sky-400" />,
    seatLabel: 'recruiter seat',
    sla: '99.5% uptime',
    supportSla: '48h email',
    features: [
      `500 session credits/month — covers ~${Math.floor(500 / CREDIT_COSTS.mockInterview20)} × 20-min interviews (${CREDIT_COSTS.mockInterview20} credits each)`,
      `AI interviews at live rates (${CREDIT_COSTS.mockInterview20}/${CREDIT_COSTS.mockInterview30}/${CREDIT_COSTS.mockInterview45}/${CREDIT_COSTS.mockInterview60} by duration)`,
      '30 voice minutes/month (AI voice) — +5 credits/voice session',
      '500 transactional emails/month',
      '10 GB storage',
      'Up to 5 recruiter seats',
      'Candidate scoring & ranking (4 credits/evaluation)',
      'Interview question bank (500+ questions)',
      'Basic ATS integration (CSV export)',
      'Email support (48h SLA)',
      'Candidate feedback reports',
      'Job posting management',
      '1 data integration, 1 scheduling connection',
      'Overage: ₹5/credit — buy extra credits anytime',
    ],
  },
  {
    id: 'recruiter-professional',
    name: 'Recruiter Professional',
    tagline: 'For scaling teams with structured pipelines',
    infraReserve: '~$350–400/mo infrastructure reserve',
    monthlyPerSeat: 7999,
    annualPerSeat: 6399,
    minSeats: 5,
    maxSeats: 25,
    sessionCredits: 2000,
    aiInteractionCredits: 2000,
    voiceMinutes: 300,
    emailsPerMonth: 5000,
    storage: '50 GB',
    overageCreditRate: '₹4/credit',
    overageVoice: '₹1.5/extra voice min',
    color: 'text-primary',
    gradient: 'from-primary/20 to-primary/10',
    borderColor: 'border-primary/40',
    icon: <BarChart3 size={22} className="text-primary" />,
    popular: true,
    seatLabel: 'recruiter seat',
    sla: '99.7% uptime',
    supportSla: '12h priority',
    features: [
      `2,000 session credits/month — covers ~${Math.floor(2000 / CREDIT_COSTS.mockInterview20)} × 20-min interviews (${CREDIT_COSTS.mockInterview20} credits each)`,
      '200 AI interview sessions/month (mix of 20/30/45-min)',
      '300 voice minutes/month (AI voice) — +5 credits/voice session',
      '5,000 transactional emails/month',
      '50 GB storage',
      'Up to 25 recruiter seats',
      'Advanced candidate analytics dashboard',
      'Custom competency frameworks',
      'Full ATS integration (Greenhouse, Lever, etc.)',
      'Priority support (12h SLA)',
      'Placement drive management',
      'Bulk candidate import/export',
      'Interview recording & playback',
      'Team collaboration tools',
      'Multiple data + scheduling integrations',
      'Overage: ₹4/credit — buy extra credits anytime',
    ],
  },
  {
    id: 'recruiter-business',
    name: 'Business',
    tagline: 'For large orgs with compliance & custom needs',
    infraReserve: '~$600/mo infrastructure reserve',
    monthlyPerSeat: 19999,
    annualPerSeat: 15999,
    minSeats: 25,
    maxSeats: null,
    sessionCredits: 10000,
    aiInteractionCredits: 10000,
    voiceMinutes: 1000,
    emailsPerMonth: 25000,
    storage: '200 GB',
    overageCreditRate: '₹3/credit',
    overageVoice: '₹1/extra voice min',
    color: 'text-amber-400',
    gradient: 'from-amber-500/20 to-orange-500/10',
    borderColor: 'border-amber-500/40',
    icon: <Crown size={22} className="text-amber-400" />,
    seatLabel: 'recruiter seat',
    sla: '99.9% uptime SLA',
    supportSla: '1h phone',
    features: [
      `10,000 session credits/month — covers ~${Math.floor(10000 / CREDIT_COSTS.mockInterview20)} × 20-min interviews (${CREDIT_COSTS.mockInterview20} credits each)`,
      '1,000+ AI interview sessions/month (mix of all durations)',
      '1,000+ voice minutes/month (AI voice) — +5 credits/voice session',
      '25,000+ transactional emails/month',
      '200 GB storage',
      'Unlimited recruiter seats',
      'Dedicated success manager',
      'Custom AI model fine-tuning',
      'SSO / SAML integration',
      'SOC 2 Type II compliance',
      'Custom SLA (99.9% uptime guarantee)',
      'White-label option available',
      'On-premise deployment option',
      'Custom reporting & BI integration',
      'Priority phone support (1h SLA)',
      'Quarterly business reviews',
      'Unlimited data + scheduling integrations',
      'Overage: ₹3/credit — buy extra credits anytime',
    ],
  },
];

const bulkCreditPacks = [
  { id: 'pack-100', credits: 100, price: 490, bonus: 0, label: '100 Credits', perCredit: '₹4.9/credit' },
  { id: 'pack-500', credits: 500, price: 2000, bonus: 50, label: '500 Credits', popular: true, perCredit: '₹3.6/credit' },
  { id: 'pack-1000', credits: 1000, price: 3500, bonus: 150, label: '1,000 Credits', perCredit: '₹3.1/credit' },
  { id: 'pack-5000', credits: 5000, price: 14000, bonus: 1000, label: '5,000 Credits', perCredit: '₹2.5/credit' },
];

export default function B2BPricingContent() {
  const [billing, setBilling] = useState<'monthly' | 'annual'>('annual');
  const [seats, setSeats] = useState<Record<string, number>>({
    'recruiter-starter': 3,
    'recruiter-professional': 10,
    'recruiter-business': 30,
  });
  const [expandedFaq, setExpandedFaq] = useState<number | null>(null);
  const [showCreditRules, setShowCreditRules] = useState(false);
  const [contactForm, setContactForm] = useState({ name: '', company: '', email: '', seats: '', message: '', plan: '' });
  const [formSubmitted, setFormSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const getPrice = (plan: B2BPlan) => billing === 'annual' ? plan.annualPerSeat : plan.monthlyPerSeat;
  const getSeatCount = (planId: string) => seats[planId] || b2bPlans.find(p => p.id === planId)?.minSeats || 1;

  const updateSeats = (planId: string, delta: number) => {
    const plan = b2bPlans.find(p => p.id === planId)!;
    const current = getSeatCount(planId);
    const next = Math.max(plan.minSeats, Math.min(plan.maxSeats ?? 999, current + delta));
    setSeats(prev => ({ ...prev, [planId]: next }));
  };

  const getMonthlyTotal = (plan: B2BPlan) => {
    const seatCount = getSeatCount(plan.id);
    const pricePerSeat = getPrice(plan);
    return seatCount * pricePerSeat;
  };

  const formatPrice = (cents: number) => {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(cents);
  };

  const trialHref = (plan: B2BPlan) => {
    const params = new URLSearchParams({
      plan: plan.id,
      seats: String(getSeatCount(plan.id)),
      billing,
    });
    return `/recruiter-signup?${params.toString()}`;
  };

  const scrollToContact = (planId?: string, seatHint?: number) => {
    if (planId) {
      setContactForm((p) => ({
        ...p,
        plan: planId,
        seats: seatHint ? String(seatHint) : p.seats || String(getSeatCount(planId)),
      }));
    }
    if (typeof document !== 'undefined') {
      document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const faqs = [
    { q: 'What are session credits and how are they consumed?', a: `Session credits are consumed when a live AI interview is admitted. A 20-min interview = ${CREDIT_COSTS.mockInterview20} credits, 30-min = ${CREDIT_COSTS.mockInterview30}, 45-min = ${CREDIT_COSTS.mockInterview45}, 60-min = ${CREDIT_COSTS.mockInterview60}. LSRW = ${CREDIT_COSTS.lsrwSession}, coding assessment = ${CREDIT_COSTS.codingAssessment}, ATS check = ${CREDIT_COSTS.atsScoring}. Credits reset with the billing period.` },
    { q: 'How does seat management work?', a: 'Each recruiter seat gives one team member full access — posting jobs, running AI interviews, scoring candidates, and viewing analytics. Add or remove seats anytime from your admin dashboard.' },
    { q: 'What happens when I exceed my included credits?', a: 'You are billed at the overage rate for your plan. Starter: ₹5/credit. Professional: ₹4/credit. Business: ₹3/credit. Alternatively, buy bulk credit packs at a discounted rate before you run out.' },
    { q: 'How is AI voice usage calculated?', a: 'AI voice (TTS) costs are based on characters processed. STT costs are based on audio duration. Your included voice minutes cover typical usage. Each voice session also consumes +5 credits from your session credit pool.' },
    { q: 'What are the payment processing fees?', a: 'Payment processing has no fixed monthly subscription. Standard rate is 2% + GST per successful transaction. This is a variable cost, not included in plan pricing.' },
    { q: 'What payment methods are supported?', a: 'Indian companies can pay via UPI, net banking, or cards in INR. International companies can pay via card in USD/EUR/GBP. Multiple payment methods are fully supported.' },
    { q: 'Is there a free trial for B2B plans?', a: 'Yes — Recruiter Starter and Professional plans come with a 14-day free trial, no credit card required. Business/Enterprise plans include a custom POC period.' },
    { q: 'Can I buy extra credits without upgrading my plan?', a: 'Yes. Bulk credit packs are available at discounted rates. The more you buy, the lower the per-credit cost. Credits from packs never expire within your subscription period.' },
  ];

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactForm.name.trim() || !contactForm.company.trim() || !contactForm.email.trim()) {
      toast.error('Name, company, and email are required');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/b2b-sales-inquiry', {
        method: 'POST',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(contactForm),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not send inquiry');
      setFormSubmitted(true);
      toast.success('Thanks — our team will reach out shortly');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not send inquiry');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="text-foreground">
      {/* Header */}
      <div className="relative overflow-hidden border-b border-border">
        <div className="absolute inset-0 bg-gradient-to-br from-primary-deep/20 via-transparent to-sky-900/20 pointer-events-none" />
        <div className="relative max-w-7xl mx-auto px-6 py-16 text-center">
          <div className="inline-flex items-center gap-2 bg-primary/10 border border-primary/30 rounded-full px-4 py-1.5 mb-6">
            <Building2 size={14} className="text-primary" />
            <span className="text-primary text-sm font-medium">B2B Recruiter Plans — Credit-Based Pricing</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold text-foreground mb-4 tracking-tight">
            Hire smarter with<br />
            <span className="bg-primary bg-clip-text text-transparent">AI-powered interviews</span>
          </h1>
          <p className="text-ink-3 text-lg max-w-2xl mx-auto mb-4">
            {`Each plan includes a fixed monthly credit allowance. Credits are consumed at admit time — ${CREDIT_COSTS.mockInterview20} for 20-min, ${CREDIT_COSTS.mockInterview30} for 30-min, ${CREDIT_COSTS.mockInterview45} for 45-min, ${CREDIT_COSTS.mockInterview60} for 60-min. No hidden charges.`}
          </p>
          <div className="inline-flex items-center gap-2 bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-2 mb-4">
            <AlertCircle size={13} className="text-amber-400" />
            <span className="text-amber-300 text-xs">Pricing reflects real infrastructure costs: AI models, voice processing, database, hosting, email delivery, and scheduling services. Payment processing: 2% + GST per transaction (variable, not in plan price).</span>
          </div>

          {/* Credit Rules Toggle */}
          <button
            onClick={() => setShowCreditRules(!showCreditRules)}
            className="inline-flex items-center gap-2 bg-primary/10 border border-primary/30 rounded-xl px-4 py-2 mb-6 hover:bg-primary/20 transition-colors"
          >
            <Coins size={13} className="text-primary" />
            <span className="text-primary text-xs font-medium">View credit consumption rules</span>
            <ChevronDown size={12} className={`text-primary transition-transform ${showCreditRules ? 'rotate-180' : ''}`} />
          </button>

          {showCreditRules && (
            <div className="max-w-2xl mx-auto mb-6 bg-card border border-border rounded-2xl overflow-hidden text-left">
              <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-card">
                <div className="flex items-center gap-2">
                  <Coins size={15} className="text-primary" />
                  <span className="text-sm font-700 text-foreground">Credit Consumption Rules</span>
                </div>
                <button onClick={() => setShowCreditRules(false)} className="text-ink-3 hover:text-white">
                  <X size={14} />
                </button>
              </div>
              <div className="divide-y divide-stage-line/50">
                {CREDIT_RULES.map((rule, i) => (
                  <div key={i} className="flex items-center justify-between px-5 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-base">{rule.icon}</span>
                      <div>
                        <span className="text-sm text-foreground">{rule.action}</span>
                        {rule.note && <span className="text-xs text-muted-foreground ml-1">({rule.note})</span>}
                      </div>
                    </div>
                    <span className="text-sm font-700 text-primary whitespace-nowrap ml-4">{rule.credits} credits</span>
                  </div>
                ))}
              </div>
              <div className="px-5 py-3 bg-amber-500/10 border-t border-amber-500/20">
                <p className="text-xs text-amber-300">
                  <strong>Example:</strong> A 30-min AI interview = <strong>{CREDIT_COSTS.mockInterview30} credits</strong> at session admit (same rate as the live product).
                </p>
              </div>
            </div>
          )}

          {/* Billing Toggle */}
          <div className="inline-flex items-center bg-card border border-border rounded-xl p-1 gap-1">
            <button
              onClick={() => setBilling('monthly')}
              className={`px-5 py-2 rounded-lg text-sm font-medium transition-all ${billing === 'monthly' ? 'bg-slate-700 text-foreground shadow' : 'text-ink-3 hover:text-foreground'}`}
            >
              Monthly
            </button>
            <button
              onClick={() => setBilling('annual')}
              className={`px-5 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${billing === 'annual' ? 'bg-slate-700 text-foreground shadow' : 'text-ink-3 hover:text-foreground'}`}
            >
              Annual
              <span className="text-[10px] font-bold bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded-full">Save 20%</span>
            </button>
          </div>
        </div>
      </div>

      {/* Plan Cards */}
      <div className="max-w-7xl mx-auto px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {b2bPlans.map((plan) => {
            const price = getPrice(plan);
            const seatCount = getSeatCount(plan.id);
            const monthlyTotal = getMonthlyTotal(plan);

            return (
              <div
                key={plan.id}
                className={`relative rounded-2xl border bg-gradient-to-b ${plan.gradient} ${plan.borderColor} p-6 flex flex-col gap-5 ${plan.popular ? 'ring-2 ring-primary/50 ring-offset-2 ring-offset-stage' : ''}`}
              >
                {plan.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="bg-primary text-white text-xs font-bold px-3 py-1 rounded-full shadow-lg">Most Popular</span>
                  </div>
                )}

                {/* Header */}
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    {plan.icon}
                    <span className="font-bold text-foreground text-lg">{plan.name}</span>
                  </div>
                  <p className="text-ink-3 text-xs">{plan.tagline}</p>
                  <div className="mt-2 inline-flex items-center gap-1 bg-card border border-border/50 rounded-lg px-2 py-1">
                    <Info size={10} className="text-muted-foreground" />
                    <span className="text-[10px] text-muted-foreground">{plan.infraReserve}</span>
                  </div>
                </div>

                {/* Price */}
                <div>
                  <div className="flex items-end gap-1">
                    <span className="text-3xl font-bold text-foreground">{formatPrice(price)}</span>
                    <span className="text-ink-3 text-sm mb-1">/{plan.seatLabel}/mo</span>
                  </div>
                  {billing === 'annual' && (
                    <p className="text-xs text-emerald-400 font-medium mt-0.5">Billed annually (20% off)</p>
                  )}
                </div>

                {/* Credit Badge */}
                <div className="bg-card border border-primary/30 rounded-xl px-4 py-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-1.5">
                      <Coins size={14} className="text-primary" />
                      <span className="text-sm font-700 text-foreground">{plan.sessionCredits.toLocaleString('en-IN')} credits/month</span>
                    </div>
                    <span className="text-xs font-600 text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                      {plan.id === 'recruiter-starter' ? '50 sessions' : plan.id === 'recruiter-professional' ? '200 sessions' : '1,000 sessions'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-[10px] text-ink-3">
                    <span>20-min: {CREDIT_COSTS.mockInterview20} credits</span>
                    <span>30-min: {CREDIT_COSTS.mockInterview30} credits</span>
                    <span>45-min: {CREDIT_COSTS.mockInterview45} credits</span>
                    <span>Voice add-on: +5 credits</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1.5">Overage: <span className="text-primary font-600">{plan.overageCreditRate}</span></p>
                </div>

                {/* Seat Selector */}
                <div className="bg-card rounded-xl p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-ink-3">Recruiter seats</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => updateSeats(plan.id, -1)}
                        className="w-6 h-6 rounded-lg bg-slate-700 hover:bg-slate-600 flex items-center justify-center transition-colors"
                      >
                        <Minus size={12} className="text-foreground" />
                      </button>
                      <span className="text-foreground font-bold text-sm w-6 text-center">{seatCount}</span>
                      <button
                        onClick={() => updateSeats(plan.id, 1)}
                        className="w-6 h-6 rounded-lg bg-slate-700 hover:bg-slate-600 flex items-center justify-center transition-colors"
                      >
                        <Plus size={12} className="text-foreground" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">Monthly total</span>
                    <span className="text-sm font-bold text-foreground">{formatPrice(monthlyTotal)}/mo</span>
                  </div>
                </div>

                {/* Features */}
                <ul className="flex flex-col gap-2 flex-1">
                  {plan.features.map((f, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Check size={13} className="text-emerald-400 mt-0.5 shrink-0" />
                      <span className="text-xs text-foreground leading-relaxed">{f}</span>
                    </li>
                  ))}
                </ul>

                {/* SLA badges */}
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 text-[10px] bg-card border border-border rounded-lg px-2 py-1 text-ink-3">
                    <Shield size={9} /> {plan.sla}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] bg-card border border-border rounded-lg px-2 py-1 text-ink-3">
                    <Headphones size={9} /> {plan.supportSla}
                  </span>
                </div>

                {/* CTA */}
                {plan.id === 'recruiter-business' ? (
                  <button
                    type="button"
                    onClick={() => scrollToContact(plan.id, seatCount)}
                    className={`w-full text-center py-2.5 rounded-xl text-sm font-bold transition-all ${plan.popular ? 'bg-primary hover:bg-primary-deep text-white' : 'bg-slate-700 hover:bg-slate-600 text-white'}`}
                  >
                    Contact Sales
                  </button>
                ) : (
                  <Link
                    href={trialHref(plan)}
                    className={`w-full text-center py-2.5 rounded-xl text-sm font-bold transition-all ${plan.popular ? 'bg-primary hover:bg-primary-deep text-white' : 'bg-slate-700 hover:bg-slate-600 text-white'}`}
                  >
                    Start Free Trial
                  </Link>
                )}
              </div>
            );
          })}
        </div>

        {/* Enterprise */}
        <div className="mt-6 rounded-2xl border border-border bg-gradient-to-r from-slate-800/60 to-slate-900/60 p-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-500/20 to-orange-500/10 border border-amber-500/30 flex items-center justify-center">
              <Globe size={22} className="text-amber-400" />
            </div>
            <div>
              <h3 className="text-foreground font-bold text-lg">Enterprise</h3>
              <p className="text-ink-3 text-sm">Custom credits, seats, SLA, white-label, on-premise. ~$1,000+/mo infra reserve.</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right hidden md:block">
              <p className="text-foreground font-bold">Custom pricing</p>
              <p className="text-ink-3 text-xs">Starting from ₹1,00,000/mo</p>
            </div>
            <button
              type="button"
              onClick={() => scrollToContact('enterprise')}
              className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-sm font-bold transition-colors whitespace-nowrap"
            >
              Contact Sales
            </button>
          </div>
        </div>
      </div>

      {/* Credit Breakdown Table */}
      <div className="max-w-7xl mx-auto px-6 pb-12">
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-border bg-card">
            <div className="flex items-center gap-2">
              <Coins size={18} className="text-primary" />
              <h2 className="text-base font-bold text-foreground">Credit consumption — B2B plan breakdown</h2>
            </div>
            <p className="text-xs text-ink-3 mt-1">Exact sessions you can run per plan per month at standard credit rates.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left px-5 py-3 text-xs font-700 text-ink-3">Action</th>
                  <th className="text-center px-3 py-3 text-xs font-700 text-sky-400">Starter (500)</th>
                  <th className="text-center px-3 py-3 text-xs font-700 text-primary">Professional (2,000)</th>
                  <th className="text-center px-3 py-3 text-xs font-700 text-amber-400">Business (10,000)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stage-line/50">
                {[
                  { action: '20-min AI interview', credits: CREDIT_COSTS.mockInterview20, starter: Math.floor(500 / CREDIT_COSTS.mockInterview20), pro: Math.floor(2000 / CREDIT_COSTS.mockInterview20), biz: Math.floor(10000 / CREDIT_COSTS.mockInterview20) },
                  { action: '30-min AI interview', credits: CREDIT_COSTS.mockInterview30, starter: Math.floor(500 / CREDIT_COSTS.mockInterview30), pro: Math.floor(2000 / CREDIT_COSTS.mockInterview30), biz: Math.floor(10000 / CREDIT_COSTS.mockInterview30) },
                  { action: '45-min AI interview', credits: CREDIT_COSTS.mockInterview45, starter: Math.floor(500 / CREDIT_COSTS.mockInterview45), pro: Math.floor(2000 / CREDIT_COSTS.mockInterview45), biz: Math.floor(10000 / CREDIT_COSTS.mockInterview45) },
                  { action: '60-min AI interview', credits: CREDIT_COSTS.mockInterview60, starter: Math.floor(500 / CREDIT_COSTS.mockInterview60), pro: Math.floor(2000 / CREDIT_COSTS.mockInterview60), biz: Math.floor(10000 / CREDIT_COSTS.mockInterview60) },
                  { action: 'Voice add-on (TTS)', credits: 5, starter: 'per session', pro: 'per session', biz: 'per session' },
                  { action: 'AI evaluation/scoring', credits: 4, starter: 125, pro: 500, biz: 2500 },
                  { action: 'LSRW session', credits: 8, starter: 62, pro: 250, biz: 1250 },
                  { action: 'Coding assessment', credits: 5, starter: 100, pro: 400, biz: 2000 },
                  { action: 'Resume ATS check', credits: 3, starter: 166, pro: 666, biz: 3333 },
                  { action: 'AI coaching / Q&A', credits: 2, starter: 250, pro: 1000, biz: 5000 },
                ].map((row, i) => (
                  <tr key={i} className="hover:bg-slate-700/20">
                    <td className="px-5 py-2.5 text-xs text-foreground">{row.action}</td>
                    <td className="px-3 py-2.5 text-center">
                      <span className="text-xs font-700 text-primary bg-primary/10 px-2 py-0.5 rounded-full">{row.credits}</span>
                    </td>
                    <td className="px-3 py-2.5 text-center text-xs text-sky-400 font-600">{row.starter}</td>
                    <td className="px-3 py-2.5 text-center text-xs text-primary font-600">{row.pro}</td>
                    <td className="px-3 py-2.5 text-center text-xs text-amber-400 font-600">{row.biz}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border bg-card">
                  <td className="px-5 py-3 text-xs font-700 text-foreground">Total credits/month</td>
                  <td className="px-3 py-3 text-center text-xs text-ink-3">—</td>
                  <td className="px-3 py-3 text-center text-xs font-700 text-sky-400">500</td>
                  <td className="px-3 py-3 text-center text-xs font-700 text-primary">2,000</td>
                  <td className="px-3 py-3 text-center text-xs font-700 text-amber-400">10,000</td>
                </tr>
                <tr className="bg-card">
                  <td className="px-5 py-3 text-xs font-700 text-foreground">Overage rate</td>
                  <td className="px-3 py-3 text-center text-xs text-ink-3">—</td>
                  <td className="px-3 py-3 text-center text-xs text-sky-400 font-600">₹5/credit</td>
                  <td className="px-3 py-3 text-center text-xs text-primary font-600">₹4/credit</td>
                  <td className="px-3 py-3 text-center text-xs text-amber-400 font-600">₹3/credit</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>

      {/* Bulk Credit Packs */}
      <div className="max-w-7xl mx-auto px-6 pb-12">
        <div className="text-center mb-8">
          <h2 className="text-2xl font-bold text-foreground mb-2">Bulk Credit Packs</h2>
          <p className="text-ink-3 text-sm">Buy extra credits at a discount. Credits never expire within your subscription period.</p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {bulkCreditPacks.map((pack) => (
            <div
              key={pack.id}
              className={`relative rounded-xl border p-5 text-center ${pack.popular ? 'border-primary/50 bg-primary/10' : 'border-border bg-card'}`}
            >
              {pack.popular && (
                <div className="absolute -top-2.5 left-1/2 -translate-x-1/2">
                  <span className="bg-primary text-white text-[10px] font-bold px-2 py-0.5 rounded-full">Best Value</span>
                </div>
              )}
              <div className="text-2xl font-bold text-foreground mb-1">{pack.label}</div>
              {pack.bonus > 0 && (
                <div className="text-xs text-emerald-400 font-medium mb-2">+{pack.bonus} bonus credits</div>
              )}
              <div className="text-lg font-bold text-foreground mb-1">₹{pack.price.toLocaleString('en-IN')}</div>
              <div className="text-xs text-ink-3">{pack.perCredit}</div>
              <button className={`mt-3 w-full py-2 rounded-lg text-xs font-bold transition-colors ${pack.popular ? 'bg-primary hover:bg-primary-deep text-white' : 'bg-slate-700 hover:bg-slate-600 text-white'}`}>
                Buy Pack
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* FAQ */}
      <div className="max-w-3xl mx-auto px-6 pb-12">
        <h2 className="text-2xl font-bold text-foreground text-center mb-8">Frequently Asked Questions</h2>
        <div className="space-y-3">
          {faqs.map((faq, i) => (
            <div key={i} className="border border-border rounded-xl overflow-hidden">
              <button
                onClick={() => setExpandedFaq(expandedFaq === i ? null : i)}
                className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-card transition-colors"
              >
                <span className="text-sm font-medium text-foreground">{faq.q}</span>
                {expandedFaq === i ? <ChevronUp size={16} className="text-ink-3 shrink-0" /> : <ChevronDown size={16} className="text-ink-3 shrink-0" />}
              </button>
              {expandedFaq === i && (
                <div className="px-5 pb-4 text-sm text-ink-3 leading-relaxed border-t border-border/50 pt-3">
                  {faq.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Contact Form */}
      <div id="contact" className="max-w-2xl mx-auto px-6 pb-16">
        <div className="bg-card border border-border rounded-2xl p-8">
          <h2 className="text-xl font-bold text-foreground mb-2 text-center">Talk to Sales</h2>
          <p className="text-ink-3 text-sm text-center mb-6">For Enterprise plans, custom credits, or volume discounts.</p>
          {formSubmitted ? (
            <div className="text-center py-8">
              <div className="w-12 h-12 bg-emerald-500/20 rounded-full flex items-center justify-center mx-auto mb-3">
                <Check size={24} className="text-emerald-400" />
              </div>
              <p className="text-foreground font-medium">Thanks! We'll be in touch within 24 hours.</p>
            </div>
          ) : (
            <form onSubmit={handleContactSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <input
                  type="text"
                  placeholder="Your name"
                  value={contactForm.name}
                  onChange={e => setContactForm(p => ({ ...p, name: e.target.value }))}
                  className="bg-card border border-border rounded-xl px-4 py-2.5 text-sm text-foreground placeholder-muted-foreground focus:outline-none focus:border-primary"
                  required
                />
                <input
                  type="text"
                  placeholder="Company"
                  value={contactForm.company}
                  onChange={e => setContactForm(p => ({ ...p, company: e.target.value }))}
                  className="bg-card border border-border rounded-xl px-4 py-2.5 text-sm text-foreground placeholder-muted-foreground focus:outline-none focus:border-primary"
                  required
                />
              </div>
              <input
                type="email"
                placeholder="Work email"
                value={contactForm.email}
                onChange={e => setContactForm(p => ({ ...p, email: e.target.value }))}
                className="w-full bg-card border border-border rounded-xl px-4 py-2.5 text-sm text-foreground placeholder-muted-foreground focus:outline-none focus:border-primary"
                required
              />
              <input
                type="number"
                placeholder="Estimated seats needed"
                value={contactForm.seats}
                onChange={e => setContactForm(p => ({ ...p, seats: e.target.value }))}
                className="w-full bg-card border border-border rounded-xl px-4 py-2.5 text-sm text-foreground placeholder-muted-foreground focus:outline-none focus:border-primary"
              />
              <select
                value={contactForm.plan}
                onChange={(e) => setContactForm((p) => ({ ...p, plan: e.target.value }))}
                className="w-full bg-card border border-border rounded-xl px-4 py-2.5 text-sm text-foreground focus:outline-none focus:border-primary"
              >
                <option value="">Plan interest (optional)</option>
                <option value="recruiter-starter">Recruiter Starter</option>
                <option value="recruiter-professional">Recruiter Professional</option>
                <option value="recruiter-business">Recruiter Business</option>
                <option value="enterprise">Enterprise</option>
              </select>
              <textarea
                placeholder="Tell us about your hiring needs..."
                value={contactForm.message}
                onChange={e => setContactForm(p => ({ ...p, message: e.target.value }))}
                rows={3}
                className="w-full bg-card border border-border rounded-xl px-4 py-2.5 text-sm text-foreground placeholder-muted-foreground focus:outline-none focus:border-primary resize-none"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 bg-primary hover:bg-primary-deep disabled:opacity-50 text-white rounded-xl text-sm font-bold transition-colors inline-flex items-center justify-center gap-2"
              >
                {submitting ? <Loader2 size={16} className="animate-spin" /> : null}
                {submitting ? 'Sending…' : 'Send Message'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
