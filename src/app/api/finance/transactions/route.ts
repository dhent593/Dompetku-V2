import { NextRequest, NextResponse } from 'next/server';
import {
  getAuthenticatedSupabase,
  applySessionCookies,
  UUID_REGEX,
} from '@/lib/server/supabaseServer';
import {
  fetchUserPockets,
  mapTransactionRow,
  reconcilePocketBalances,
} from '@/lib/server/financeMappers';

export async function POST(req: NextRequest) {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const tx = await req.json();
    const amount = Number(tx?.amount);
    if (!tx?.title || isNaN(amount) || amount <= 0) {
      return NextResponse.json({ error: 'Invalid transaction payload' }, { status: 400 });
    }

    const pocketsBefore = await fetchUserPockets(client, user.id);
    const validPocketId = tx.pocketId && UUID_REGEX.test(tx.pocketId) ? tx.pocketId : null;
    const validRecipientId =
      tx.category === 'transfer' && tx.recipient && UUID_REGEX.test(tx.recipient)
        ? tx.recipient
        : null;
    const isInternalTransfer =
      tx.category === 'transfer' &&
      Boolean(validRecipientId && pocketsBefore.some((p) => p.id === validRecipientId));

    const expected = new Map<string, number>();
    if (validPocketId) {
      const src = pocketsBefore.find((p) => p.id === validPocketId);
      if (src) {
        const delta = isInternalTransfer || tx.type === 'expense' ? -amount : amount;
        expected.set(src.id, Math.max(0, src.balance + delta));
      }
    }
    if (isInternalTransfer && validRecipientId) {
      const dst = pocketsBefore.find((p) => p.id === validRecipientId);
      if (dst) {
        expected.set(dst.id, dst.balance + amount);
      }
    }

    const { data, error } = await client
      .from('transactions')
      .insert({
        user_id: user.id,
        title: String(tx.title),
        category: tx.category,
        amount,
        type: isInternalTransfer ? 'expense' : tx.type,
        date: tx.date,
        date_group: tx.dateGroup,
        time: tx.time,
        timestamp: tx.timestamp,
        icon_name: tx.iconName,
        card_number: tx.cardNumber,
        recipient: isInternalTransfer ? validRecipientId : (tx.recipient || null),
        note: tx.note,
        pocket_id: validPocketId,
        pocket_name: tx.pocketName,
      })
      .select('*')
      .single();

    if (error || !data) {
      return NextResponse.json({ error: error?.message || 'Insert failed' }, { status: 400 });
    }

    // Let SQL trigger handle primary update, and reconcile any missing transfer recipient / clamp edge cases
    const pockets = await reconcilePocketBalances(client, user.id, expected);

    const res = NextResponse.json({
      transaction: mapTransactionRow(data),
      pockets,
    });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Create transaction API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
