import { NextRequest, NextResponse } from 'next/server';
import {
  getAuthenticatedSupabase,
  applySessionCookies,
} from '@/lib/server/supabaseServer';
import { mapCardRow } from '@/lib/server/financeMappers';

export async function POST(req: NextRequest) {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const card = await req.json();
    if (card.isDefault) {
      await client.from('payment_cards').update({ is_default: false }).eq('user_id', user.id);
    }

    const { data, error } = await client
      .from('payment_cards')
      .insert({
        user_id: user.id,
        bank_name: card.bankName,
        account_number: card.accountNumber,
        account_holder: card.accountHolder,
        card_holder: card.cardHolder,
        card_number_mask: card.cardNumberMask,
        card_expiry: card.cardExpiry,
        brand: card.brand || 'visa',
        is_default: card.isDefault || false,
        color_gradient: card.colorGradient,
      })
      .select('*')
      .single();

    if (error || !data) {
      return NextResponse.json({ error: error?.message || 'Insert failed' }, { status: 400 });
    }

    const res = NextResponse.json({ card: mapCardRow(data) });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Create card API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
