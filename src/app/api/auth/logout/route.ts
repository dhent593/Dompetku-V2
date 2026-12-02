import { NextResponse } from 'next/server';
import {
  getAuthenticatedSupabase,
  clearSessionCookies,
} from '@/lib/server/supabaseServer';

export async function POST() {
  try {
    const { client, user } = await getAuthenticatedSupabase();
    if (user) {
      await client.auth.signOut().catch(() => {});
    }
  } catch {
    // ignore signOut errors during logout
  }

  const res = NextResponse.json({ success: true });
  clearSessionCookies(res);
  return res;
}
