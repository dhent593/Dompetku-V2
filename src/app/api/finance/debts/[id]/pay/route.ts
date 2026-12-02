import { NextRequest, NextResponse } from 'next/server';
import {
  getAuthenticatedSupabase,
  applySessionCookies,
  UUID_REGEX,
} from '@/lib/server/supabaseServer';
import { fetchUserPockets, mapTransactionRow } from '@/lib/server/financeMappers';
import { computeTxDateGroup, getLocalDateString } from '@/lib/utils';

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const debtId = params.id;
    if (!UUID_REGEX.test(debtId)) {
      return NextResponse.json({ error: 'Invalid debt ID' }, { status: 400 });
    }

    const body = await req.json();
    const rawAmount = Number(body?.amount);
    const pocketId = body?.pocketId && UUID_REGEX.test(body.pocketId) ? body.pocketId : undefined;

    if (isNaN(rawAmount) || rawAmount <= 0) {
      return NextResponse.json({ error: 'Invalid payment amount' }, { status: 400 });
    }

    const { data: debt, error: debtErr } = await client
      .from('debts')
      .select('*')
      .eq('id', debtId)
      .eq('user_id', user.id)
      .single();

    if (debtErr || !debt || Number(debt.remaining_amount) <= 0) {
      return NextResponse.json({ error: 'Debt not found or already paid off' }, { status: 404 });
    }

    const actualPay = Math.min(rawAmount, Number(debt.remaining_amount));
    let resolvedPocketName = 'Pembayaran Manual';

    if (pocketId) {
      const { data: pkt } = await client
        .from('pockets')
        .select('id, name, balance')
        .eq('id', pocketId)
        .eq('user_id', user.id)
        .single();

      if (!pkt || Number(pkt.balance) < actualPay) {
        return NextResponse.json({ error: 'Saldo kantong tidak mencukupi' }, { status: 400 });
      }
      resolvedPocketName = pkt.name;
    }

    const newRemaining = Math.max(0, Number(debt.remaining_amount) - actualPay);
    const newPaidCount = (debt.paid_installments || 0) + 1;
    const newStatus = newRemaining === 0 ? 'paid_off' : debt.status;
    const todayStr = body?.date || getLocalDateString();

    await client.from('debt_payments').insert({
      debt_id: debtId,
      user_id: user.id,
      date: todayStr,
      amount: actualPay,
      pocket_id: pocketId || null,
      pocket_name: pocketId ? resolvedPocketName : 'Pembayaran Manual / Tunai',
    });

    await client
      .from('debts')
      .update({
        remaining_amount: newRemaining,
        paid_installments: newPaidCount,
        status: newStatus,
      })
      .eq('id', debtId)
      .eq('user_id', user.id);

    // Insert transaction so the transaction trigger deducts the linked pocket ONCE
    const { data: txData } = await client
      .from('transactions')
      .insert({
        user_id: user.id,
        title: `Cicilan: ${debt.title}`,
        category: 'bill',
        amount: actualPay,
        type: 'expense',
        date: todayStr,
        date_group: computeTxDateGroup(todayStr),
        time: body?.time || new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        timestamp: body?.timestamp || Date.now(),
        icon_name: 'Wifi',
        note: pocketId
          ? `Bayar cicilan ke ${debt.lender} via kantong ${resolvedPocketName}`
          : `Bayar cicilan ke ${debt.lender} (Manual / Tanpa Kantong)`,
        pocket_id: pocketId || null,
        pocket_name: resolvedPocketName,
      })
      .select('*')
      .single();

    const pockets = await fetchUserPockets(client, user.id);

    const res = NextResponse.json({
      ok: true,
      transaction: txData ? mapTransactionRow(txData) : null,
      pockets,
    });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Pay debt API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
