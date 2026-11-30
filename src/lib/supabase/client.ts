'use client';

import { createBrowserClient } from '@supabase/ssr';

const PFX = 'sb_';

const canUseCookies = (() => {
  let cache: boolean | null = null;
  return () => {
    if (typeof document === 'undefined') return false;
    if (cache !== null) return cache;
    const k = '__sb_test__';
    document.cookie = `${k}=1; Path=/; SameSite=None; Secure; Partitioned`;
    cache = document.cookie.includes(k);
    document.cookie = `${k}=; Path=/; Max-Age=0; SameSite=None; Secure`;
    return cache;
  };
})();

const fromCookies = () =>
  typeof document === 'undefined'
    ? []
    : document.cookie
        .split(';')
        .filter(Boolean)
        .map((c) => {
          const parts = c.trim().split('=');
          const name = parts[0];
          const rest = parts.slice(1);
          return { name: name.trim(), value: decodeURIComponent(rest.join('=')) };
        })
        .filter((c) => c.name);

const fromStorage = () => {
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith(PFX))
      .map((k) => ({ name: k.slice(PFX.length), value: localStorage.getItem(k) || '' }));
  } catch {
    return [];
  }
};

const setCookie = (name: string, value: string, options?: any) => {
  let s = `${name}=${encodeURIComponent(value)}; Path=${options?.path || '/'}; SameSite=None; Secure; Partitioned`;
  if (options?.maxAge) s += `; Max-Age=${options.maxAge}`;
  if (options?.domain) s += `; Domain=${options.domain}`;
  if (options?.expires) s += `; Expires=${new Date(options.expires).toUTCString()}`;
  document.cookie = s;
};

const deleteCookie = (name: string) => {
  if (typeof document === 'undefined') return;
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  const domains = ['', host, host ? `.${host}` : ''].filter(Boolean);
  const variants = [
    'Path=/; SameSite=Lax',
    'Path=/; SameSite=None; Secure',
    'Path=/; SameSite=None; Secure; Partitioned',
  ];
  variants.forEach((attrs) => {
    document.cookie = `${name}=; Max-Age=0; ${attrs}`;
    domains.forEach((domain) => {
      document.cookie = `${name}=; Max-Age=0; Domain=${domain}; ${attrs}`;
    });
  });
};

const getToken = () => {
  if (typeof document !== 'undefined') {
    const cookies = document.cookie.split(';').map((c) => c.trim().split('='));
    const found = cookies.find(([k]) => k.includes('auth-token'));
    if (found && found[1]) {
      try {
        return decodeURIComponent(found.slice(1).join('='));
      } catch {
        return found.slice(1).join('=');
      }
    }
  }
  const fromStore = fromStorage().find((c) => c.name.includes('auth-token'))?.value;
  if (fromStore) return fromStore;
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem('auth-token');
      if (raw) return raw;
    }
  } catch {}
  return null;
};

const getCsrfCookie = () =>
  document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/)?.[1] ?? '';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

if (typeof window !== 'undefined' && !(window as any).__sb_patched__) {
  (window as any).__sb_patched__ = true;
  const orig = window.fetch.bind(window);
  window.fetch = (input, init) => {
    let url =
      typeof input === 'string'
        ? input
        : input instanceof URL
        ? input.href
        : (input as Request).url;

    // Route Supabase REST requests to local REST endpoint
    const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    if (
      url.includes('/rest/v1/') &&
      (url.includes('supabase.co') || (sbUrl && url.startsWith(sbUrl)))
    ) {
      const restIdx = url.indexOf('/rest/v1/');
      url = '/api' + url.slice(restIdx);
    }

    if (!url.startsWith('/') && !url.startsWith(window.location.origin)) return orig(input, init);

    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    const token = getToken();
    if (token && !headers.has('x-sb-token')) headers.set('x-sb-token', token);
    // Server middleware rejects mutating /api calls without the double-submit CSRF header.
    if (MUTATING_METHODS.has(method) && !headers.has('x-csrf-token')) {
      const csrf = getCsrfCookie();
      if (csrf) headers.set('x-csrf-token', decodeURIComponent(csrf));
    }
    return orig(url, { ...(init || {}), headers });
  };
}

export function createClient() {
  const client = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => (canUseCookies() ? fromCookies() : fromStorage()),
        setAll(cookiesToSet) {
          if (typeof document === 'undefined') return;
          if (canUseCookies()) {
            cookiesToSet.forEach(({ name, value, options }) =>
              value ? setCookie(name, value, options) : deleteCookie(name)
            );
          } else {
            cookiesToSet.forEach(({ name, value, options }) => {
              try {
                value
                  ? localStorage.setItem(`${PFX}${name}`, value)
                  : localStorage.removeItem(`${PFX}${name}`);
              } catch {}
              if (value) setCookie(name, value, options);
            });
          }
        },
      },
    }
  );

  const getLocalJwtUser = () => {
    const token = getToken();
    if (!token) return null;
    try {
      const parts = token.split('.');
      if (parts.length === 3) {
        const payloadJson = atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'));
        const payload = JSON.parse(payloadJson);
        if (payload && payload.id) {
          return {
            id: payload.id,
            email: payload.email,
            user_metadata: {
              full_name: payload.full_name,
              role: payload.role,
            },
            app_metadata: {
              role: payload.role,
              provider: 'local',
            },
            role: payload.role,
            aud: 'authenticated',
            created_at: new Date().toISOString(),
          };
        }
      }
    } catch {}
    return null;
  };

  const origGetUser = client.auth.getUser.bind(client.auth);
  client.auth.getUser = async (jwt?: string) => {
    // FAST PATH: Check local JWT immediately (0ms)
    const localUser = getLocalJwtUser();
    if (localUser) {
      return { data: { user: localUser }, error: null };
    }

    try {
      const res = await origGetUser(jwt);
      if (res?.data?.user) return res;
    } catch {}

    try {
      if (typeof window !== 'undefined') {
        const res = await fetch('/api/auth/me', { method: 'GET', credentials: 'include' });
        if (res.ok) {
          const data = await res.json();
          if (data?.user) {
            const u = {
              id: data.user.id,
              email: data.user.email,
              user_metadata: {
                full_name: data.user.fullName || data.user.full_name,
                role: data.user.role,
              },
              app_metadata: {
                role: data.user.role,
                provider: 'local',
              },
              role: data.user.role,
              aud: 'authenticated',
              created_at: new Date().toISOString(),
            };
            return { data: { user: u }, error: null };
          }
        }
      }
    } catch {}

    return { data: { user: null }, error: new Error('User not found') as any };
  };

  const origGetSession = client.auth.getSession.bind(client.auth);
  client.auth.getSession = async () => {
    // FAST PATH: Check local JWT immediately (0ms)
    const localUser = getLocalJwtUser();
    if (localUser) {
      const session: any = {
        access_token: getToken() || '',
        token_type: 'bearer',
        user: localUser,
        expires_at: Math.floor(Date.now() / 1000) + 7 * 86400,
      };
      return { data: { session }, error: null };
    }

    try {
      const res = await origGetSession();
      if (res?.data?.session?.user) return res;
    } catch {}

    try {
      if (typeof window !== 'undefined') {
        const res = await fetch('/api/auth/me', { method: 'GET', credentials: 'include' });
        if (res.ok) {
          const data = await res.json();
          if (data?.user) {
            const u = {
              id: data.user.id,
              email: data.user.email,
              user_metadata: {
                full_name: data.user.fullName || data.user.full_name,
                role: data.user.role,
              },
              app_metadata: {
                role: data.user.role,
                provider: 'local',
              },
              role: data.user.role,
              aud: 'authenticated',
              created_at: new Date().toISOString(),
            };
            const session: any = {
              access_token: getToken() || '',
              token_type: 'bearer',
              user: u,
              expires_at: Math.floor(Date.now() / 1000) + 7 * 86400,
            };
            return { data: { session }, error: null };
          }
        }
      }
    } catch {}

    return { data: { session: null }, error: null };
  };

  return client;
}
