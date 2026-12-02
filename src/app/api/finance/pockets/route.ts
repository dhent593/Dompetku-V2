import { NextRequest, NextResponse } from 'next/server';
import {
  getAuthenticatedSupabase,
  applySessionCookies,
} from '@/lib/server/supabaseServer';
import { mapPocketRow, mapTransactionRow } from '@/lib/server/financeMappers';

export async function POST(req: NextRequest) {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const initialBalance = Math.max(0, Number(body.balance || 0));
    const initialTx = body.initialTransaction;

    // Insert pocket with balance = 0 if an initial income transaction is also recorded
    // so the transaction SQL trigger sets the balance once without double-crediting.
    const basePayload = {
      user_id: user.id,
      name: String(body.name || ''),
      balance: initialTx && initialBalance > 0 ? 0 : initialBalance,
      target_amount: Number(body.targetAmount || 0),
      color: body.color || '#635BFF',
      icon_name: body.iconName || 'WalletCards',
    };

    let result = await client
      .from('pockets')
      .insert({ ...basePayload, is_asset: body.isAsset ?? false })
      .select('*')
      .single();

    if (result.error && (result.error.message?.includes('is_asset') || result.error.code === '42703')) {
      result = await client.from('pockets').insert(basePayload).select('*').single();
    }

    if (result.error || !result.data) {
      return NextResponse.json({ error: result.error?.message || 'Insert failed' }, { status: 400 });
    }

    let createdTx = null;
    if (initialTx && initialBalance > 0) {
      const { data: txData } = await client
        .from('transactions')
        .insert({
          user_id: user.id,
          title: initialTx.title || `Setoran Awal: ${result.data.name}`,
          category: 'other',
          amount: initialBalance,
          type: 'income',
          date: initialTx.date,
          date_group: initialTx.dateGroup,
          time: initialTx.time,
          timestamp: initialTx.timestamp,
          icon_name: initialTx.iconName || 'ArrowDownLeft',
          note: initialTx.note || `Saldo awal pembukaan kantong ${result.data.name}`,
          pocket_id: result.data.id,
          pocket_name: result.data.name,
        })
        .select('*')
        .single();

      if (txData) {
        createdTx = mapTransactionRow(txData);
      }
    }

    // Re-read authoritative pocket after trigger
    const { data: finalPocket } = await client
      .from('pockets')
      .select('*')
      .eq('id', result.data.id)
      .eq('user_id', user.id)
      .single();

    const res = NextResponse.json({
      pocket: mapPocketRow(finalPocket || result.data),
      transaction: createdTx,
    });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Create pocket API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
