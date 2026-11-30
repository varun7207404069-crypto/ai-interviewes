/**
 * POST /api/admin/org-tenant
 * Assign a shared tenant_id to org members (for admission concurrency caps).
 *
 * Body: { tenant_id: string, member_ids: string[] }
 */
import { NextRequest } from 'next/server';
import { requireAdmin, isAdminAuth } from '@/lib/security/requireAdmin';
import {
  secureJson,
  badRequestResponse,
} from '@/lib/security/apiHelpers';
import { isValidUUID, sanitizeString } from '@/lib/security/sanitize';
import { setOrgTenantMembers } from '@/lib/interview/admission';

export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if (!isAdminAuth(auth)) return auth.error;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return badRequestResponse('Invalid JSON body');
  }

  const tenantId = sanitizeString(String(body.tenant_id ?? ''));
  const rawMembers = Array.isArray(body.member_ids) ? body.member_ids : [];
  const memberIds = rawMembers
    .map((id) => sanitizeString(String(id ?? '')))
    .filter((id) => isValidUUID(id));

  if (!isValidUUID(tenantId)) {
    return badRequestResponse('tenant_id must be a valid UUID');
  }
  if (memberIds.length === 0) {
    return badRequestResponse('member_ids must be a non-empty array of UUIDs');
  }
  if (memberIds.length > 500) {
    return badRequestResponse('member_ids max is 500 per request');
  }

  // Org admins may only assign their own tenant unless they are platform admins.
  const { data: profile } = await auth.supabase
    .from('user_profiles')
    .select('role, tenant_id')
    .eq('id', auth.user.id)
    .maybeSingle();

  const isPlatform =
    profile?.role === 'admin' || profile?.role === 'super_admin';
  if (!isPlatform) {
    const callerTenant = profile?.tenant_id || auth.user.id;
    if (tenantId !== callerTenant) {
      return secureJson(
        { error: 'org_admin may only assign their own tenant_id' },
        403
      );
    }
  }

  const result = await setOrgTenantMembers({
    tenantId,
    memberUserIds: memberIds,
  });

  if (!result.ok) {
    return secureJson({ error: result.error || 'Failed to set org tenant' }, 500);
  }

  return secureJson({
    ok: true,
    tenant_id: tenantId,
    updated: result.updated ?? 0,
  });
}
