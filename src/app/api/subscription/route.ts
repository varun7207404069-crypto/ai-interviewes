import { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { secureJson } from '@/lib/security/apiHelpers';
import { localDb } from '@/lib/localDb';

function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return Boolean(url && !url.includes('your-project') && !url.includes('example.com'));
}

export async function GET(request: NextRequest) {
  try {
    let user: any = null;
    try {
      const supabase = await createClient();
      const authRes = await supabase.auth.getUser();
      user = authRes.data?.user;
    } catch {}

    const userId = user?.id || 'default-user';
    const tenantId = 'default-tenant';

    // 1. Check localDb first for persistent subscription
    let subscription: any = localDb.getSubscription(userId);

    // 2. If no subscription in localDb, check Supabase (if configured)
    if (!subscription && isSupabaseConfigured()) {
      try {
        const supabase = await createClient();
        const { data: subData } = await supabase
          .from('subscriptions')
          .select('*')
          .eq('tenant_id', tenantId)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (subData) subscription = subData;
      } catch {}
    }

    // 3. If still no subscription, create standard Starter subscription and save in localDb
    if (!subscription) {
      subscription = localDb.upsertSubscription({
        user_id: userId,
        tenant_id: tenantId,
        plan_name: 'Starter Plan',
        tier: 'Starter',
        credits_total: 10000,
        credits_remaining: 10000,
        price: 999,
        billing_cycle: 'monthly',
        features: [
          '100 AI Interactions/mo',
          '30 Voice Minutes/mo (AI voice)',
          '500 Emails/mo',
          '5 GB Storage',
          '5 Resume ATS Checks',
          '1 data integration, 1 scheduling',
          'Overage: ₹15/AI · ₹2/voice min',
        ],
      });
    }

    return secureJson({ data: { subscription, usage: [] } });
  } catch (err: any) {
    return secureJson({ error: err?.message || 'Internal server error' }, 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    let user: any = null;
    try {
      const supabase = await createClient();
      const authRes = await supabase.auth.getUser();
      user = authRes.data?.user;
    } catch {}

    const userId = user?.id || 'default-user';
    const body = await request.json().catch(() => ({}));
    const { action, tier, credits, credits_to_add } = body;

    // A) Switch Plan
    if (action === 'switch_plan') {
      const PLAN_DEFAULTS: Record<string, { plan_name: string; price: number; credits: number; features: string[] }> = {
        Starter: {
          plan_name: 'Starter Plan',
          price: 999,
          credits: 10000,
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
        Professional: {
          plan_name: 'Professional Plan',
          price: 2499,
          credits: 50000,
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
        Business: {
          plan_name: 'Business Plan',
          price: 4999,
          credits: 200000,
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
      };

      const selected = PLAN_DEFAULTS[tier] || PLAN_DEFAULTS['Starter'];
      const updated = localDb.upsertSubscription({
        user_id: userId,
        plan_name: selected.plan_name,
        tier: tier || 'Starter',
        price: selected.price,
        credits_total: selected.credits,
        credits_remaining: selected.credits,
        features: selected.features,
      });

      return secureJson({ success: true, subscription: updated });
    }

    // B) Top-Up Credits
    if (action === 'topup' || credits_to_add || credits) {
      const amount = Number(credits || credits_to_add);
      if (!amount || amount <= 0) {
        return secureJson({ error: 'Invalid credit amount' }, 400);
      }

      const updated = localDb.addCredits(userId, amount);
      return secureJson({ success: true, subscription: updated });
    }

    return secureJson({ error: 'Invalid action' }, 400);
  } catch (err: any) {
    return secureJson({ error: err?.message || 'Internal server error' }, 500);
  }
}
