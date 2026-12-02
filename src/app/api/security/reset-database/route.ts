import { NextRequest, NextResponse } from 'next/server';
import {
  getAuthenticatedSupabase,
  createAnonServerClient,
  applySessionCookies,
} from '@/lib/server/supabaseServer';

export async function POST(req: NextRequest) {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user || !user.email) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const password = typeof body?.password === 'string' ? body.password.trim() : '';
    if (!password) {
      return NextResponse.json(
        { success: false, error: 'Silakan masukkan password untuk konfirmasi.' },
        { status: 400 }
      );
    }

    // Verify password server-side using a separate anon client so browser auth state isn't mutated
    const verifier = createAnonServerClient();
    const { error: authError } = await verifier.auth.signInWithPassword({
      email: user.email,
      password,
    });

    if (authError) {
      return NextResponse.json(
        { success: false, error: 'Password salah. Verifikasi akun gagal.' },
        { status: 401 }
      );
    }

    // Delete all user financial records cleanly in dependency order
    await client.from('debt_payments').delete().eq('user_id', user.id);
    await client.from('transactions').delete().eq('user_id', user.id);
    await client.from('debts').delete().eq('user_id', user.id);
    await client.from('assets').delete().eq('user_id', user.id);
    await client.from('category_budgets').delete().eq('user_id', user.id);
    await client.from('notes').delete().eq('user_id', user.id);
    await client.from('wishlists').delete().eq('user_id', user.id);
    await client.from('payment_cards').delete().eq('user_id', user.id);
    await client.from('pockets').delete().eq('user_id', user.id);
    await client
      .from('profiles')
      .update({ balance: 0, total_balance: 0 })
      .eq('id', user.id);

    const res = NextResponse.json({ success: true });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Reset database API error:', err);
    return NextResponse.json(
      { success: false, error: 'Terjadi kesalahan saat mereset database.' },
      { status: 500 }
    );
  }
}
