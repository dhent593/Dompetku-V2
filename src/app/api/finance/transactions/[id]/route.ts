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
      return NextResponse.json({ error: 'Invalid transaction ID' }, { status: 400 });
    }

    const updates = await req.json();

    // 1. Fetch existing transaction & pockets before update
    const [{ data: existingRow, error: existErr }, pocketsBefore] = await Promise.all([
      client.from('transactions').select('*').eq('id', id).eq('user_id', user.id).single(),
      fetchUserPockets(client, user.id),
    ]);

    if (existErr || !existingRow) {
      return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
    }

    const expected = new Map<string, number>();
    const getCur = (pid: string) =>
      expected.has(pid) ? expected.get(pid)! : (pocketsBefore.find((p) => p.id === pid)?.balance ?? 0);

    const wasInternalTransfer =
      existingRow.category === 'transfer' &&
      Boolean(
        existingRow.recipient &&
          UUID_REGEX.test(existingRow.recipient) &&
          pocketsBefore.some((p) => p.id === existingRow.recipient)
      );

    // Revert existing transaction delta in exact arithmetic
    if (existingRow.pocket_id && pocketsBefore.some((p) => p.id === existingRow.pocket_id)) {
      const oldAmt = Number(existingRow.amount);
      const revDelta =
        wasInternalTransfer || existingRow.type === 'expense' ? oldAmt : -oldAmt;
      expected.set(existingRow.pocket_id, getCur(existingRow.pocket_id) + revDelta);
    }
    if (wasInternalTransfer && existingRow.recipient) {
      expected.set(existingRow.recipient, getCur(existingRow.recipient) - Number(existingRow.amount));
    }

    // Build payload
    const nextCategory = updates.category !== undefined ? updates.category : existingRow.category;
    const nextAmount = updates.amount !== undefined ? Number(updates.amount) : Number(existingRow.amount);
    if (isNaN(nextAmount) || nextAmount <= 0) {
      return NextResponse.json({ error: 'Invalid amount' }, { status: 400 });
    }

    let nextPocketId: string | null = existingRow.pocket_id;
    let nextRecipient: string | null = existingRow.recipient;
    if (nextCategory === 'transfer') {
      if ('recipient' in updates) {
        nextRecipient =
          updates.recipient && UUID_REGEX.test(updates.recipient) ? updates.recipient : null;
      }
    } else {
      nextRecipient = null;
    }

    const willBeInternalTransfer =
      nextCategory === 'transfer' &&
      Boolean(
        nextRecipient &&
          UUID_REGEX.test(nextRecipient) &&
          pocketsBefore.some((p) => p.id === nextRecipient)
      );
    const nextType = willBeInternalTransfer
      ? 'expense'
      : updates.type !== undefined
      ? updates.type
      : existingRow.type;

    const payload: Record<string, any> = {};
    if (updates.title !== undefined) payload.title = updates.title;
    if (updates.category !== undefined) payload.category = nextCategory;
    if (updates.amount !== undefined) payload.amount = nextAmount;
    payload.type = nextType;
    if (updates.date !== undefined) payload.date = updates.date;
    if (updates.dateGroup !== undefined) payload.date_group = updates.dateGroup;
    if (updates.time !== undefined) payload.time = updates.time;
    if (updates.timestamp !== undefined) payload.timestamp = updates.timestamp;
    if (updates.iconName !== undefined) payload.icon_name = updates.iconName;
    if (updates.cardNumber !== undefined) payload.card_number = updates.cardNumber;
    if (updates.note !== undefined) payload.note = updates.note;
    if (updates.pocketName !== undefined) payload.pocket_name = updates.pocketName;

    if ('pocketId' in updates) {
      nextPocketId = updates.pocketId && UUID_REGEX.test(updates.pocketId) ? updates.pocketId : null;
      payload.pocket_id = nextPocketId;
    }

    if (nextCategory === 'transfer') {
      if ('recipient' in updates) {
        payload.recipient = nextRecipient;
      }
    } else {
      payload.recipient = null;
    }

    // Apply new transaction delta in exact arithmetic
    if (nextPocketId && pocketsBefore.some((p) => p.id === nextPocketId)) {
      const appDelta = willBeInternalTransfer || nextType === 'expense' ? -nextAmount : nextAmount;
      expected.set(nextPocketId, getCur(nextPocketId) + appDelta);
    }
    if (willBeInternalTransfer && nextRecipient) {
      expected.set(nextRecipient, getCur(nextRecipient) + nextAmount);
    }

    // Validate no negative balance resulted
    for (const [pid, bal] of Array.from(expected.entries())) {
      const orig = pocketsBefore.find((p) => p.id === pid)?.balance ?? 0;
      if (bal < 0 && bal < orig) {
        return NextResponse.json(
          { error: 'Saldo kantong tidak mencukupi untuk perubahan transaksi ini.' },
          { status: 400 }
        );
      }
    }

    const { data, error } = await client
      .from('transactions')
      .update(payload)
      .eq('id', id)
      .eq('user_id', user.id)
      .select('*')
      .single();

    if (error || !data) {
      return NextResponse.json({ error: error?.message || 'Update failed' }, { status: 400 });
    }

    const pockets = await reconcilePocketBalances(client, user.id, expected);

    const res = NextResponse.json({
      transaction: mapTransactionRow(data),
      pockets,
    });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Update transaction API error:', err);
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
      return NextResponse.json({ error: 'Invalid transaction ID' }, { status: 400 });
    }

    const [{ data: existingRow }, pocketsBefore] = await Promise.all([
      client.from('transactions').select('*').eq('id', id).eq('user_id', user.id).single(),
      fetchUserPockets(client, user.id),
    ]);

    const expected = new Map<string, number>();
    if (existingRow) {
      const amt = Number(existingRow.amount);
      const wasInternalTransfer =
        existingRow.category === 'transfer' &&
        Boolean(
          existingRow.recipient &&
            UUID_REGEX.test(existingRow.recipient) &&
            pocketsBefore.some((p) => p.id === existingRow.recipient)
        );
      if (existingRow.pocket_id && pocketsBefore.some((p) => p.id === existingRow.pocket_id)) {
        const pkt = pocketsBefore.find((p) => p.id === existingRow.pocket_id)!;
        const delta = wasInternalTransfer || existingRow.type === 'expense' ? amt : -amt;
        expected.set(pkt.id, Math.max(0, pkt.balance + delta));
      }
      if (wasInternalTransfer && existingRow.recipient) {
        const dst = pocketsBefore.find((p) => p.id === existingRow.recipient);
        if (dst) {
          expected.set(dst.id, Math.max(0, dst.balance - amt));
        }
      }
    }

    const { error } = await client
      .from('transactions')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const pockets = await reconcilePocketBalances(client, user.id, expected);

    const res = NextResponse.json({ ok: true, pockets });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Delete transaction API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
