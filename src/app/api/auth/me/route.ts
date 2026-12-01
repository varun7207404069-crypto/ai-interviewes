import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/auth';
import { sql } from '@/lib/db';
import { localDb } from '@/lib/localDb';

export async function GET(request: NextRequest) {
  try {
    const token =
      request.cookies.get('auth-token')?.value ||
      request.headers.get('authorization')?.replace('Bearer ', '');

    if (!token) {
      return NextResponse.json({ user: null }, { status: 401 });
    }

    const payload = verifyToken(token);
    if (!payload) {
      return NextResponse.json({ user: null }, { status: 401 });
    }

    let foundUser: { id: string; email: string; full_name: string; role: string; avatar_initials?: string } | null = null;

    // FAST PATH: Check localDb first (0ms)
    const localUser = localDb.findUserById(payload.id);
    if (localUser) {
      foundUser = localUser as any;
    } else {
      try {
        const [user] = await sql`
          SELECT id, full_name, email, role, avatar_initials, created_at
          FROM public.users
          WHERE id = ${payload.id}
        `;
        if (user) foundUser = user as any;
      } catch {}
    }

    if (!foundUser) {
      const user = localDb.findUserById(payload.id);
      if (user) foundUser = user as any;
    }

    if (!foundUser) {
      return NextResponse.json({ user: null }, { status: 401 });
    }

    const sessionRole = payload.role || foundUser.role;

    return NextResponse.json({
      user: {
        id: foundUser.id,
        email: foundUser.email,
        fullName: foundUser.full_name,
        role: sessionRole,
        avatarInitials: foundUser.avatar_initials || 'US',
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Server error' }, { status: 500 });
  }
}
