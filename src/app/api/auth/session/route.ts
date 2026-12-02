import { NextResponse } from 'next/server';
import {
  getAuthenticatedSupabase,
  isSupabaseServerConfigured,
  applySessionCookies,
  sanitizeProfileRow,
} from '@/lib/server/supabaseServer';

export const dynamic = 'force-dynamic';

export async function GET() {
  const configured = isSupabaseServerConfigured();
  if (!configured) {
    return NextResponse.json({ configured: false, authenticated: false, user: null });
  }

  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ configured: true, authenticated: false, user: null });
    }

    const { data: profileData } = await client
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    const profile = sanitizeProfileRow(profileData, user);
    const res = NextResponse.json({
      configured: true,
      authenticated: true,
      user: profile,
    });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Session check error:', err);
    return NextResponse.json({ configured: true, authenticated: false, user: null });
  }
}
