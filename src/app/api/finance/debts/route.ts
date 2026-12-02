import { NextRequest, NextResponse } from 'next/server';
import {
  getAuthenticatedSupabase,
  applySessionCookies,
} from '@/lib/server/supabaseServer';
import { mapDebtRow } from '@/lib/server/financeMappers';

export async function POST(req: NextRequest) {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const debt = await req.json();
    const { data, error } = await client
      .from('debts')
      .insert({
        user_id: user.id,
        title: debt.title,
        lender: debt.lender,
        total_amount: Number(debt.totalAmount),
        remaining_amount: Number(debt.remainingAmount),
        due_date: debt.dueDate,
        installment_count:
          debt.installmentCount && Number(debt.installmentCount) > 0
            ? Number(debt.installmentCount)
            : null,
        paid_installments: debt.paidInstallments || 0,
        status: debt.status || 'active',
        reminder_notes: debt.reminderNotes,
      })
      .select('*')
      .single();

    if (error || !data) {
      return NextResponse.json({ error: error?.message || 'Insert failed' }, { status: 400 });
    }

    const res = NextResponse.json({ debt: mapDebtRow(data, []) });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Create debt API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
