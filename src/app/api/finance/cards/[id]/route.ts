import { NextRequest, NextResponse } from 'next/server';
import {
  getAuthenticatedSupabase,
  applySessionCookies,
  UUID_REGEX,
} from '@/lib/server/supabaseServer';

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const id = params.id;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'Invalid card ID' }, { status: 400 });
    }

    const updates = await req.json();
    if (updates.isDefault === true) {
      await client.from('payment_cards').update({ is_default: false }).eq('user_id', user.id);
    }

    const payload: Record<string, any> = {};
    if (updates.bankName !== undefined) payload.bank_name = updates.bankName;
    if (updates.accountNumber !== undefined) payload.account_number = updates.accountNumber;
    if (updates.accountHolder !== undefined) payload.account_holder = updates.accountHolder;
    if (updates.cardHolder !== undefined) payload.card_holder = updates.cardHolder;
    if (updates.cardNumberMask !== undefined) payload.card_number_mask = updates.cardNumberMask;
    if (updates.cardExpiry !== undefined) payload.card_expiry = updates.cardExpiry;
    if (updates.brand !== undefined) payload.brand = updates.brand;
    if (updates.isDefault !== undefined) payload.is_default = updates.isDefault;
    if (updates.colorGradient !== undefined) payload.color_gradient = updates.colorGradient;

    const { error } = await client
      .from('payment_cards')
      .update(payload)
      .eq('id', id)
      .eq('user_id', user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const res = NextResponse.json({ ok: true });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Update card API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const id = params.id;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'Invalid card ID' }, { status: 400 });
    }

    const { error } = await client
      .from('payment_cards')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const res = NextResponse.json({ ok: true });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Delete card API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
