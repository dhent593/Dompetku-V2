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
      return NextResponse.json({ error: 'Invalid debt ID' }, { status: 400 });
    }

    const updates = await req.json();
    const payload: Record<string, any> = {};
    if (updates.title !== undefined) payload.title = updates.title;
    if (updates.lender !== undefined) payload.lender = updates.lender;
    if (updates.totalAmount !== undefined) payload.total_amount = Number(updates.totalAmount);
    if (updates.remainingAmount !== undefined) payload.remaining_amount = Number(updates.remainingAmount);
    if (updates.dueDate !== undefined) payload.due_date = updates.dueDate;
    if ('installmentCount' in updates) {
      payload.installment_count =
        updates.installmentCount && Number(updates.installmentCount) > 0
          ? Number(updates.installmentCount)
          : null;
    }
    if (updates.paidInstallments !== undefined) payload.paid_installments = updates.paidInstallments;
    if (updates.status !== undefined) payload.status = updates.status;
    if (updates.reminderNotes !== undefined) payload.reminder_notes = updates.reminderNotes;

    const { error } = await client
      .from('debts')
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
    console.error('Update debt API error:', err);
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
      return NextResponse.json({ error: 'Invalid debt ID' }, { status: 400 });
    }

    const refund = req.nextUrl.searchParams.get('refund') === 'true';
    const deletedTransactionIds: string[] = [];
    const expected = new Map<string, number>();

    if (refund) {
      const { data: debtRow } = await client
        .from('debts')
        .select('id, title, lender, paid_installments')
        .eq('id', id)
        .eq('user_id', user.id)
        .maybeSingle();

      if (debtRow) {
        const [{ data: payments }, pockets, { data: candidateTxs }] = await Promise.all([
          client
            .from('debt_payments')
            .select('id, amount, date, pocket_id, pocket_name')
            .eq('debt_id', id)
            .eq('user_id', user.id),
          fetchUserPockets(client, user.id),
          client
            .from('transactions')
            .select('id, amount, date, pocket_id, note')
            .eq('user_id', user.id)
            .eq('title', `Cicilan: ${debtRow.title}`)
            .eq('category', 'bill')
            .eq('type', 'expense')
            .order('created_at', { ascending: false }),
        ]);

        const txs = candidateTxs || [];
        const usedTxIds = new Set<string>();
        const paymentList = payments || [];

        if (paymentList.length > 0) {
          for (const payment of paymentList) {
            const payAmt = Number(payment.amount || 0);
            const matchTx =
              txs.find(
                (tx) =>
                  !usedTxIds.has(tx.id) &&
                  Number(tx.amount) === payAmt &&
                  tx.date === payment.date
              ) ||
              txs.find((tx) => !usedTxIds.has(tx.id) && Number(tx.amount) === payAmt);

            if (matchTx) {
              usedTxIds.add(matchTx.id);
              deletedTransactionIds.push(matchTx.id);
            }

            const targetPocketId =
              payment.pocket_id ||
              matchTx?.pocket_id ||
              pockets.find(
                (p) =>
                  payment.pocket_name &&
                  !String(payment.pocket_name).toLowerCase().includes('manual') &&
                  p.name.toLowerCase() === String(payment.pocket_name).toLowerCase()
              )?.id;

            if (targetPocketId && payAmt > 0) {
              const pkt = pockets.find((p) => p.id === targetPocketId);
              if (pkt) {
                const current = expected.get(pkt.id) ?? pkt.balance;
                expected.set(pkt.id, current + payAmt);
              }
            }
          }
        } else if ((debtRow.paid_installments || 0) > 0) {
          const matched = txs
            .filter(
              (tx) =>
                !debtRow.lender ||
                !tx.note ||
                String(tx.note).includes(debtRow.lender)
            )
            .slice(0, debtRow.paid_installments);

          for (const tx of matched) {
            deletedTransactionIds.push(tx.id);
            if (tx.pocket_id) {
              const pkt = pockets.find((p) => p.id === tx.pocket_id);
              if (pkt) {
                const current = expected.get(pkt.id) ?? pkt.balance;
                expected.set(pkt.id, current + Number(tx.amount || 0));
              }
            }
          }
        }

        if (deletedTransactionIds.length > 0) {
          await client
            .from('transactions')
            .delete()
            .in('id', deletedTransactionIds)
            .eq('user_id', user.id);
        }
      }
    }

    const { error } = await client
      .from('debts')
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
    console.error('Delete debt API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
