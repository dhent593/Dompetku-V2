import { NextRequest, NextResponse } from 'next/server';
import {
  getAuthenticatedSupabase,
  applySessionCookies,
  UUID_REGEX,
} from '@/lib/server/supabaseServer';
import {
  fetchUserPockets,
  reconcilePocketBalances,
} from '@/lib/server/financeMappers';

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
      return NextResponse.json({ error: 'Invalid asset ID' }, { status: 400 });
    }

    const updates = await req.json();
    const payload: Record<string, any> = {};
    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.currentValue !== undefined) payload.current_value = Number(updates.currentValue);
    if (updates.purchasePrice !== undefined) payload.purchase_price = Number(updates.purchasePrice);
    if (updates.purchaseDate !== undefined) payload.purchase_date = updates.purchaseDate;
    if (updates.notes !== undefined) payload.notes = updates.notes;

    const { error } = await client
      .from('assets')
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
    console.error('Update asset API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function DELETE(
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
      return NextResponse.json({ error: 'Invalid asset ID' }, { status: 400 });
    }

    const refund = req.nextUrl.searchParams.get('refund') === 'true';
    const deletedTransactionIds: string[] = [];
    const expected = new Map<string, number>();

    if (refund) {
      const { data: assetRow } = await client
        .from('assets')
        .select('id, name, purchase_price, purchase_date')
        .eq('id', id)
        .eq('user_id', user.id)
        .maybeSingle();

      if (assetRow) {
        const pockets = await fetchUserPockets(client, user.id);
        const { data: candidateTxs } = await client
          .from('transactions')
          .select('id, amount, date, pocket_id')
          .eq('user_id', user.id)
          .eq('title', `Beli Aset: ${assetRow.name}`)
          .eq('category', 'investment')
          .eq('type', 'expense')
          .order('created_at', { ascending: false });

        const txs = candidateTxs || [];
        const targetPrice = Number(assetRow.purchase_price || 0);
        const matchTx =
          txs.find(
            (tx) =>
              Number(tx.amount) === targetPrice &&
              (!assetRow.purchase_date || tx.date === assetRow.purchase_date)
          ) ||
          txs.find((tx) => Number(tx.amount) === targetPrice) ||
          txs[0];

        if (matchTx) {
          deletedTransactionIds.push(matchTx.id);
          if (matchTx.pocket_id) {
            const pkt = pockets.find((p) => p.id === matchTx.pocket_id);
            if (pkt) {
              expected.set(pkt.id, pkt.balance + Number(matchTx.amount));
            }
          }

          await client
            .from('transactions')
            .delete()
            .eq('id', matchTx.id)
            .eq('user_id', user.id);
        }
      }
    }

    const { error } = await client
      .from('assets')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const updatedPockets =
      expected.size > 0
        ? await reconcilePocketBalances(client, user.id, expected)
        : undefined;

    const res = NextResponse.json({
      ok: true,
      deletedTransactionIds,
      ...(updatedPockets ? { pockets: updatedPockets } : {}),
    });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Delete asset API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
