import { NextRequest, NextResponse } from 'next/server';
import {
  getAuthenticatedSupabase,
  applySessionCookies,
  sanitizeProfileRow,
} from '@/lib/server/supabaseServer';

export async function PATCH(req: NextRequest) {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    // Strict allowlist: never allow client to mutate mpin_hash, pin_created, balance, or total_balance directly
    const payload: Record<string, any> = {};
    if (typeof body?.name === 'string' && body.name.trim()) {
      payload.name = body.name.trim();
    }
    if (typeof body?.avatarUrl === 'string' && body.avatarUrl.trim()) {
      payload.avatar_url = body.avatarUrl.trim();
    }
    if (typeof body?.biometricEnabled === 'boolean') {
      payload.biometric_enabled = body.biometricEnabled;
    }
    if (typeof body?.pinEnabled === 'boolean') {
      // Only allow enabling PIN if the user actually created one
      if (body.pinEnabled) {
        const { data: current } = await client
          .from('profiles')
          .select('pin_created, mpin_hash')
          .eq('id', user.id)
          .single();
        if (!current?.pin_created || !current?.mpin_hash) {
          return NextResponse.json(
            { error: 'Buat mPIN terlebih dahulu sebelum mengaktifkan kunci.' },
            { status: 400 }
          );
        }
      }
      payload.pin_enabled = body.pinEnabled;
    }

    if (Object.keys(payload).length === 0) {
      return NextResponse.json({ success: true });
    }

    const { data: updatedRow, error } = await client
      .from('profiles')
      .update(payload)
      .eq('id', user.id)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: 'Gagal memperbarui profil.' }, { status: 400 });
    }

    const res = NextResponse.json({
      success: true,
      user: sanitizeProfileRow(updatedRow, user),
    });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Profile PATCH error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
