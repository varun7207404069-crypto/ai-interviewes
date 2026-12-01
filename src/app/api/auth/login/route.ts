import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { localDb } from '@/lib/localDb';
import { verifyPassword, signToken } from '@/lib/auth';
import { initializeDatabaseTables } from '@/lib/initDb';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    const { email, password } = body;

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }

    const normalizedEmail = email.trim().toLowerCase();
    let foundUser: { id: string; email: string; full_name: string; password_hash: string; role: string } | null = null;

    try {
      await initializeDatabaseTables();
      const [user] = await sql`
        SELECT id, full_name, email, password_hash, role
        FROM public.users
        WHERE email = ${normalizedEmail}
      `;
      if (user) {
        foundUser = user as any;
      }
    } catch {
      // Local database fallback
      const user = localDb.findUserByEmail(normalizedEmail);
      if (user) {
        foundUser = user as any;
      }
    }

    if (!foundUser) {
      // Also check localDb in case user was registered locally
      const localUser = localDb.findUserByEmail(normalizedEmail);
      if (localUser) {
        foundUser = localUser;
      }
    }

    if (!foundUser) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    // Verify hashed password with bcrypt
    const valid = await verifyPassword(password, foundUser.password_hash);
    if (!valid) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    // Strict workspace-to-DB-role verification: NEVER mutate or elevate a user's stored DB role on login.
    const WORKSPACE_ROLES: Record<string, Set<string>> = {
      candidate: new Set(['candidate']),
      recruiter: new Set(['recruiter', 'evaluator', 'faculty']),
      admin: new Set(['admin', 'super_admin', 'institution_admin', 'org_admin', 'placement_officer']),
    };

    const requestedWorkspace =
      typeof body.role === 'string' && Object.prototype.hasOwnProperty.call(WORKSPACE_ROLES, body.role)
        ? body.role
        : null;
    const effectiveRole = (foundUser.role || 'candidate').toLowerCase();

    if (requestedWorkspace && !WORKSPACE_ROLES[requestedWorkspace].has(effectiveRole)) {
      const workspaceLabel =
        requestedWorkspace === 'admin'
          ? 'Admin'
          : requestedWorkspace === 'recruiter'
          ? 'Recruiter'
          : 'Candidate';
      return NextResponse.json(
        {
          error: `Access denied. This account does not have ${workspaceLabel} credentials.`,
        },
        { status: 403 }
      );
    }

    // Issue JWT Token strictly with the user's database role
    const token = signToken({
      id: foundUser.id,
      email: foundUser.email,
      role: effectiveRole,
      full_name: foundUser.full_name,
    });

    const redirectTo =
      effectiveRole === 'super_admin' || normalizedEmail === 'superadmin@test.ai'
        ? '/super-admin'
        : effectiveRole === 'admin'
        ? '/admin-dashboard'
        : effectiveRole === 'institution_admin'
        ? '/institution-admin'
        : effectiveRole === 'org_admin'
        ? '/org-admin'
        : effectiveRole === 'recruiter'
        ? '/recruiter-dashboard'
        : '/insights';

    const response = NextResponse.json({
      success: true,
      user: {
        id: foundUser.id,
        email: foundUser.email,
        fullName: foundUser.full_name,
        role: effectiveRole,
      },
      redirectTo,
    });

    response.cookies.set('auth-token', token, {
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (err: any) {
    console.error('[Login API Error]:', err);
    return NextResponse.json(
      { error: err?.message || 'Database error during login' },
      { status: 500 }
    );
  }
}
