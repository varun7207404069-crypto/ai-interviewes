import { createServerClient } from '@supabase/ssr';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { verifyToken } from '@/lib/auth';

export async function createClient() {
  const cookieStore = await cookies();

  const client = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, {
                ...options,
                sameSite: 'none',
                secure: true,
              })
            );
          } catch {
            // Server Component read-only context — expected
          }
        },
      },
    }
  );

  const origGetUser = client.auth.getUser.bind(client.auth);
  client.auth.getUser = async (jwt?: string) => {
    // FAST PATH: verify token synchronously first (0ms)
    const token = cookieStore.get('auth-token')?.value || (jwt ?? null);
    if (token) {
      const payload = verifyToken(token);
      if (payload) {
        const customUser: any = {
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
        return { data: { user: customUser }, error: null };
      }
    }

    try {
      const res = await origGetUser(jwt);
      if (res?.data?.user) return res;
    } catch {}

    return { data: { user: null }, error: new Error('User not found') as any };
  };

  return client;
}

/**
 * Service-role client for webhooks / privileged server jobs.
 * Falls back to anon if SUPABASE_SERVICE_ROLE_KEY is not set (RLS may block writes).
 */
export function createServiceRoleClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  return createSupabaseClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
