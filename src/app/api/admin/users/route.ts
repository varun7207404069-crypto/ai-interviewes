import { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { sanitizeString } from '@/lib/security/sanitize';
import { secureJson, unauthorizedResponse, badRequestResponse, forbiddenResponse } from '@/lib/security/apiHelpers';
import { localDb } from '@/lib/localDb';

/**
 * GET /api/admin/users
 * Returns all user profiles for admin management.
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorizedResponse();

    // Verify admin role
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    const effectiveRole =
      profile?.role ||
      (user as any).role ||
      (user.user_metadata as any)?.role ||
      localDb.findUserById(user.id)?.role;

    if (!effectiveRole || !['admin', 'super_admin'].includes(effectiveRole)) {
      return forbiddenResponse('Admin access required');
    }

    const { searchParams } = new URL(request.url);
    const role = searchParams.get('role');
    const search = searchParams.get('search');

    const ALLOWED_ROLES = [
      'admin',
      'super_admin',
      'institution_admin',
      'org_admin',
      'placement_officer',
      'recruiter',
      'evaluator',
      'faculty',
      'candidate',
    ] as const;
    if (role && !ALLOWED_ROLES.includes(role as any)) {
      return badRequestResponse('Invalid role filter');
    }

    const safeSearch = search ? sanitizeString(search).slice(0, 100) : null;

    let query = supabase
      .from('user_profiles')
      .select('*')
      .order('created_at', { ascending: false });

    if (role) query = query.eq('role', role);
    if (safeSearch) query = query.or(`full_name.ilike.%${safeSearch}%,email.ilike.%${safeSearch}%`);

    const { data, error } = await query;
    let usersList = (!error && data && data.length > 0) ? data : localDb.getTable('user_profiles');

    if (error && usersList === data) {
      return secureJson({ error: 'Failed to fetch users' }, 500);
    }

    if (usersList !== data) {
      if (role) usersList = usersList.filter((u: any) => u.role === role);
      if (safeSearch) {
        const q = safeSearch.toLowerCase();
        usersList = usersList.filter(
          (u: any) => u.full_name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q)
        );
      }
      usersList = [...usersList].sort(
        (a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      );
    }

    return secureJson({ data: usersList || [] });
  } catch {
    return secureJson({ error: 'Internal server error' }, 500);
  }
}
