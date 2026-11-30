import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { localDb } from '@/lib/localDb';
import { hashPassword, signToken } from '@/lib/auth';
import { initializeDatabaseTables } from '@/lib/initDb';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    const { email, password, fullName, role = 'candidate', companyName = '' } = body;

    // 1. Validation
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return NextResponse.json({ error: 'A valid email address is required' }, { status: 400 });
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 });
    }
    if (!fullName || typeof fullName !== 'string' || !fullName.trim()) {
      return NextResponse.json({ error: 'Full name is required' }, { status: 400 });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();
    const assignedRole = (['recruiter', 'admin', 'candidate'].includes(role) ? role : 'candidate') as 'candidate' | 'recruiter' | 'admin';
    const initials = cleanName
      .split(' ')
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);

    const passwordHash = await hashPassword(password);
    let userResult: { id: string; email: string; full_name: string; role: string };
    let pgAvailable = false;

    // Try PostgreSQL first, automatically fall back to local database
    try {
      await initializeDatabaseTables();
      const [existing] = await sql`SELECT id FROM public.users WHERE email = ${normalizedEmail}`;
      if (existing) {
        return NextResponse.json(
          { error: 'An account with this email address already exists. Please log in.' },
          { status: 409 }
        );
      }

      const [newUser] = await sql`
        INSERT INTO public.users (full_name, email, password_hash, role, avatar_initials)
        VALUES (${cleanName}, ${normalizedEmail}, ${passwordHash}, ${assignedRole}, ${initials})
        RETURNING id, full_name, email, role, created_at
      `;

      await sql`
        INSERT INTO public.user_profiles (id, email, full_name, role, avatar_initials)
        VALUES (${newUser.id}, ${normalizedEmail}, ${cleanName}, ${assignedRole}, ${initials})
        ON CONFLICT (id) DO NOTHING
      `;

      if (assignedRole === 'candidate') {
        await sql`
          INSERT INTO public.candidates (user_id, name, email, avatar_initials)
          VALUES (${newUser.id}, ${cleanName}, ${normalizedEmail}, ${initials})
          ON CONFLICT (email) DO NOTHING
        `;
      } else if (assignedRole === 'recruiter') {
        await sql`
          INSERT INTO public.recruiter_profiles (user_id, company_name)
          VALUES (${newUser.id}, ${companyName.trim() || 'AI Smart Interviewer'})
        `;
      }

      userResult = newUser as any;
      pgAvailable = true;
    } catch {
      // Local database fallback
      const existing = localDb.findUserByEmail(normalizedEmail);
      if (existing) {
        return NextResponse.json(
          { error: 'An account with this email address already exists. Please log in.' },
          { status: 409 }
        );
      }

      const created = localDb.createUser({
        full_name: cleanName,
        email: normalizedEmail,
        password_hash: passwordHash,
        role: assignedRole,
        avatar_initials: initials,
      });

      if (assignedRole === 'candidate') {
        localDb.upsertCandidate({
          user_id: created.id,
          name: cleanName,
          email: normalizedEmail,
          avatar_initials: initials,
        });
      } else if (assignedRole === 'recruiter') {
        localDb.createRecruiterProfile({
          user_id: created.id,
          company_name: companyName.trim() || 'AI Smart Interviewer',
        });
      }

      userResult = {
        id: created.id,
        email: created.email,
        full_name: created.full_name,
        role: created.role,
      };
    }

    // Create JWT session token
    const token = signToken({
      id: userResult.id,
      email: userResult.email,
      role: userResult.role,
      full_name: userResult.full_name,
    });

    const response = NextResponse.json({
      success: true,
      message: 'Account created successfully',
      storage: pgAvailable ? 'postgresql' : 'local-database',
      user: {
        id: userResult.id,
        email: userResult.email,
        fullName: userResult.full_name,
        role: userResult.role,
      },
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
    console.error('[Register API Error]:', err);
    return NextResponse.json(
      { error: err?.message || 'Registration failed' },
      { status: 500 }
    );
  }
}
