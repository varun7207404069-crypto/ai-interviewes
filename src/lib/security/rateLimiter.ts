/**
 * Rate limiter for Next.js middleware and API routes.
 * Fixed window per identifier with progressive backoff for repeated violations.
 *
 * State lives in Postgres (`rate_limit_hit` RPC) so limits hold across server
 * instances and restarts. Only `fetch` is used, so this runs on the Edge runtime.
 * If the service-role key is missing or the database is unreachable, it falls
 * back to a per-process in-memory window.
 *
 * Login brute-force protection is enforced by Supabase Auth itself
 * (`[auth.rate_limit] sign_in_sign_ups` in supabase/config.toml), because
 * password sign-in goes straight from the browser to Supabase.
 */

interface RateLimitEntry {
  count: number;
  resetAt: number;
  violations: number;
  blockedUntil?: number;
}

const store = new Map<string, RateLimitEntry>();

if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of store.entries()) {
      if (entry.resetAt < now && (!entry.blockedUntil || entry.blockedUntil < now)) store.delete(key);
    }
  }, 5 * 60 * 1000);
}

export interface RateLimitConfig {
  /** Max requests allowed in the window */
  limit: number;
  /** Window duration in seconds */
  windowSecs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  blockedFor?: number; // seconds remaining in block
}

/** Scales every limit, e.g. RATE_LIMIT_MULTIPLIER=5 for local development where all tabs share one IP. */
function scaled(config: RateLimitConfig): RateLimitConfig {
  const m = Number(process.env.RATE_LIMIT_MULTIPLIER);
  return Number.isFinite(m) && m > 0 ? { ...config, limit: Math.max(1, Math.round(config.limit * m)) } : config;
}

/** Per-process fallback used when the shared store is unavailable. */
export function rateLimitInMemory(identifier: string, config: RateLimitConfig): RateLimitResult {
  // In development mode or for local loopback IPs, bypass rate limiting
  if (
    process.env.NODE_ENV !== 'production' ||
    identifier.includes('127.0.0.1') ||
    identifier.includes('::1') ||
    identifier.includes('unknown') ||
    identifier.includes('localhost')
  ) {
    return { allowed: true, remaining: 9999 };
  }

  const now = Date.now();
  const entry = store.get(identifier);

  if (entry?.blockedUntil && entry.blockedUntil > now) {
    return { allowed: false, remaining: 0, blockedFor: Math.ceil((entry.blockedUntil - now) / 1000) };
  }

  if (!entry || entry.resetAt < now) {
    store.set(identifier, { count: 1, resetAt: now + config.windowSecs * 1000, violations: entry?.violations ?? 0 });
    return { allowed: true, remaining: config.limit - 1 };
  }

  if (entry.count >= config.limit) {
    // Progressive backoff: 1min → 5min → 15min → 30min
    const violations = entry.violations + 1;
    const backoffMs = [60, 300, 900, 1800][Math.min(violations - 1, 3)] * 1000;
    store.set(identifier, { ...entry, violations, blockedUntil: now + backoffMs });
    return { allowed: false, remaining: 0, blockedFor: Math.ceil(backoffMs / 1000) };
  }

  entry.count += 1;
  return { allowed: true, remaining: config.limit - entry.count };
}

/** Calls a service-role-only RPC; returns null when the shared store can't be used. */
export async function callSecurityRpc<T>(fn: string, args: Record<string, unknown>): Promise<T | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(1500),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function rateLimit(identifier: string, config: RateLimitConfig): Promise<RateLimitResult> {
  // In development mode or for local loopback IPs, bypass rate limiting
  if (
    process.env.NODE_ENV !== 'production' ||
    identifier.includes('127.0.0.1') ||
    identifier.includes('::1') ||
    identifier.includes('unknown') ||
    identifier.includes('localhost')
  ) {
    return { allowed: true, remaining: 9999 };
  }

  const cfg = scaled(config);
  const shared = await callSecurityRpc<{ allowed: boolean; remaining: number; blocked_for?: number }>(
    'rate_limit_hit',
    { p_key: identifier, p_limit: cfg.limit, p_window_secs: cfg.windowSecs },
  );
  if (shared) return { allowed: shared.allowed, remaining: shared.remaining, blockedFor: shared.blocked_for };
  return rateLimitInMemory(identifier, cfg);
}

/** Preset configs */
export const RATE_LIMITS = {
  /** Very strict: auth endpoints (login, signup) — 5 req/min */
  AUTH: { limit: 5, windowSecs: 60 } as RateLimitConfig,
  /** Standard: general API routes — 60 req/min */
  API: { limit: 60, windowSecs: 60 } as RateLimitConfig,
  /** Relaxed: read-heavy endpoints */
  READ: { limit: 120, windowSecs: 60 } as RateLimitConfig,
  /** Strict: AI endpoints (expensive) — 15 req/min */
  AI: { limit: 15, windowSecs: 60 } as RateLimitConfig,
  /** Very strict: password reset / sensitive ops — 3 req/15min */
  SENSITIVE: { limit: 3, windowSecs: 900 } as RateLimitConfig,
};
