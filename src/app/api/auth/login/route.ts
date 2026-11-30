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

    // Role selection: if user chose candidate or recruiter during sign in, honor and persist their selection
    const requestedRole = body.role === 'recruiter' || body.role === 'candidate' ? body.role : null;
    const effectiveRole = requestedRole || foundUser.role || 'candidate';

    if (requestedRole && requestedRole !== foundUser.role) {
      try {
        await sql`
          UPDATE public.users SET role = ${requestedRole} WHERE id = ${foundUser.id}
        `;
        await sql`
          UPDATE public.user_profiles SET role = ${requestedRole} WHERE id = ${foundUser.id}
        `;
      } catch {
        // Fallback to updating in localDb
        try {
          const db = (localDb as any).ensureDbFile ? (localDb as any).ensureDbFile() : null;
          if (db) {
            const uIdx = db.users.findIndex((u: any) => u.id === foundUser?.id || u.email.toLowerCase() === normalizedEmail);
            if (uIdx >= 0) db.users[uIdx].role = requestedRole;
            const pIdx = db.user_profiles.findIndex((p: any) => p.id === foundUser?.id || p.email.toLowerCase() === normalizedEmail);
            if (pIdx >= 0) db.user_profiles[pIdx].role = requestedRole;
            (localDb as any).writeDb?.(db);
          }
        } catch {}
      }
    }

    // Issue JWT Token with the effective role
    const token = signToken({
      id: foundUser.id,
      email: foundUser.email,
      role: effectiveRole,
      full_name: foundUser.full_name,
    });

    const redirectTo = effectiveRole === 'recruiter' ? '/recruiter-dashboard' : '/insights';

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
