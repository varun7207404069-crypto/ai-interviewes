import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  const response = NextResponse.json({ success: true, message: 'Signed out successfully' });

  // Expire and delete the auth token cookie completely
  response.cookies.set('auth-token', '', {
    path: '/',
    expires: new Date(0),
    maxAge: 0,
  });
  response.cookies.delete('auth-token');

  // Also clear any sb-* cookies if present
  try {
    const allCookies = request.cookies.getAll();
    for (const c of allCookies) {
      if (c.name.startsWith('sb-') || c.name === 'auth-token' || c.name === 'csrf_token') {
        response.cookies.set(c.name, '', {
          path: '/',
          expires: new Date(0),
          maxAge: 0,
        });
        response.cookies.delete(c.name);
      }
    }
  } catch {}

  return response;
}
