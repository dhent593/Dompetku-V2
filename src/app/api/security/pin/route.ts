import { NextRequest, NextResponse } from 'next/server';
import {
  getAuthenticatedSupabase,
  applySessionCookies,
  hashPinServer,
  verifyPinHashServer,
  sanitizeProfileRow,
} from '@/lib/server/supabaseServer';

export async function POST(req: NextRequest) {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const action = body?.action;

    const { data: profile, error: fetchError } = await client
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (fetchError || !profile) {
      return NextResponse.json({ error: 'Profil tidak ditemukan.' }, { status: 404 });
    }

    if (action === 'verify') {
      const pin = typeof body?.pin === 'string' ? body.pin.trim() : '';
      if (!/^\d{4}$/.test(pin)) {
        return NextResponse.json({ valid: false, error: 'Format mPIN tidak valid.' }, { status: 400 });
      }

      const check = verifyPinHashServer(pin, profile.mpin_hash, user.id);

      // Transparently upgrade legacy 4-digit plaintext PIN to salted HMAC-SHA256 hash
      if (check.valid && check.needsRehash) {
        await client
          .from('profiles')
          .update({ mpin_hash: hashPinServer(pin, user.id) })
          .eq('id', user.id);
      }

      const res = NextResponse.json({ valid: check.valid });
      applySessionCookies(res, refreshedSession);
      return res;
    }

    if (action === 'set') {
      const oldPin = typeof body?.oldPin === 'string' ? body.oldPin.trim() : '';
      const newPin = typeof body?.newPin === 'string' ? body.newPin.trim() : '';

      if (!/^\d{4}$/.test(newPin)) {
        return NextResponse.json(
          { success: false, error: 'PIN harus berupa 4 digit angka.' },
          { status: 400 }
        );
      }

      const hasExistingPin = Boolean(
        profile.pin_created && profile.mpin_hash && profile.mpin_hash !== '1234'
      );

      if (hasExistingPin) {
        const oldCheck = verifyPinHashServer(oldPin, profile.mpin_hash, user.id);
        if (!oldCheck.valid) {
          return NextResponse.json(
            { success: false, error: 'mPIN saat ini salah.' },
            { status: 400 }
          );
        }
      }

      const hashed = hashPinServer(newPin, user.id);
      const { data: updatedProfile, error: updateErr } = await client
        .from('profiles')
        .update({
          mpin_hash: hashed,
          pin_created: true,
          pin_enabled: true,
        })
        .eq('id', user.id)
        .select('*')
        .single();

      if (updateErr) {
        return NextResponse.json(
          { success: false, error: 'Gagal menyimpan mPIN.' },
          { status: 500 }
        );
      }

      const res = NextResponse.json({
        success: true,
        user: sanitizeProfileRow(updatedProfile, user),
      });
      applySessionCookies(res, refreshedSession);
      return res;
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (err) {
    console.error('Security PIN API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
