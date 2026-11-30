'use client';
import { useState, useEffect, useCallback } from 'react';
import { createClient } from '@/lib/supabase/client';
export {
  CREDIT_COSTS,
  OPERATION_LABELS,
  INTERVIEW_DURATION_OPERATIONS,
  type CreditOperation,
} from '@/lib/billing/creditCosts';
import { CREDIT_COSTS, type CreditOperation } from '@/lib/billing/creditCosts';

export interface CreditBalance {
  remaining: number;
  total: number;
  used: number;
  usagePct: number;
  loading: boolean;
  /** True when we could not load a real subscription entitlement */
  unavailable: boolean;
}

const EMPTY: CreditBalance = {
  remaining: 0,
  total: 0,
  used: 0,
  usagePct: 0,
  loading: true,
  unavailable: false,
};

export const CREDIT_BALANCE_EVENT = 'credit_balance_updated';

export function notifyCreditBalanceChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CREDIT_BALANCE_EVENT));
  }
}

export function useCreditBalance() {
  const [balance, setBalance] = useState<CreditBalance>(EMPTY);

  useEffect(() => {
    let cancelled = false;

    async function fetchBalance() {
      try {
        const res = await fetch('/api/subscription');
        if (!res.ok) throw new Error('Subscription fetch failed');

        const json = await res.json();
        const sub = json?.data?.subscription;

        if (sub && typeof sub.credits_remaining === 'number' && typeof sub.credits_total === 'number') {
          const remaining = Math.max(0, sub.credits_remaining);
          const total = Math.max(0, sub.credits_total);
          const used = Math.max(0, total - remaining);
          const usagePct = total > 0 ? Math.round((used / total) * 100) : 0;
          if (!cancelled) {
            setBalance({ remaining, total, used, usagePct, loading: false, unavailable: false });
          }
          return;
        }

        // No subscription → treat as zero entitlement (server admit will hard-block)
        if (!cancelled) {
          setBalance({ remaining: 0, total: 0, used: 0, usagePct: 0, loading: false, unavailable: true });
        }
      } catch {
        if (!cancelled) {
          setBalance({ remaining: 0, total: 0, used: 0, usagePct: 0, loading: false, unavailable: true });
        }
      }
    }

    fetchBalance();

    // 1. Supabase Realtime channel with unique channel ID per instance
    const supabase = createClient();
    const channelId = `credit-balance-${Math.random().toString(36).slice(2)}-${Date.now()}`;
    let channel: any = null;
    try {
      channel = supabase
        .channel(channelId)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'subscriptions' }, () => {
          fetchBalance();
        })
        .subscribe();
    } catch (e) {
      console.warn('Realtime subscription failed:', e);
    }

    // 2. Window focus & custom event listeners for instant cross-component sync
    const handleSync = () => { fetchBalance(); };
    window.addEventListener('focus', handleSync);
    window.addEventListener(CREDIT_BALANCE_EVENT, handleSync);

    // 3. Fallback polling every 8s
    const pollTimer = setInterval(handleSync, 8000);

    return () => {
      cancelled = true;
      clearInterval(pollTimer);
      window.removeEventListener('focus', handleSync);
      window.removeEventListener(CREDIT_BALANCE_EVENT, handleSync);
      if (channel) {
        try {
          supabase.removeChannel(channel);
        } catch {}
      }
    };
  }, []);

  const canAfford = useCallback(
    (operation: CreditOperation) =>
      !balance.unavailable && balance.remaining >= CREDIT_COSTS[operation],
    [balance.remaining, balance.unavailable]
  );

  const getCost = useCallback((operation: CreditOperation) => CREDIT_COSTS[operation], []);

  return { balance, canAfford, getCost };
}
