import { NextResponse } from 'next/server';
import type { Transaction, YearlySummary } from '@/types';
import {
  getAuthenticatedSupabase,
  applySessionCookies,
} from '@/lib/server/supabaseServer';
import {
  mapPocketRow,
  mapTransactionRow,
  mapCardRow,
  mapDebtRow,
  mapAssetRow,
  mapBudgetRow,
  mapNoteRow,
  mapWishlistRow,
} from '@/lib/server/financeMappers';
import { isInternalPocketTransfer } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Load last 6 full calendar months of transactions for fast initial sync
    const now = new Date();
    const windowStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const syncWindowStart = `${windowStart.getFullYear()}-${String(windowStart.getMonth() + 1).padStart(2, '0')}-01`;

    const [
      pocketsRes,
      txRecentRes,
      txMetaRes,
      cardsRes,
      debtsRes,
      debtPaymentsRes,
      assetsRes,
      budgetsRes,
      notesRes,
      wishlistsRes,
    ] = await Promise.all([
      client.from('pockets').select('*').eq('user_id', user.id).order('created_at', { ascending: true }),
      client
        .from('transactions')
        .select('*')
        .eq('user_id', user.id)
        .gte('date', syncWindowStart)
        .order('date', { ascending: false })
        .order('created_at', { ascending: false }),
      client
        .from('transactions')
        .select('date, amount, type, category, recipient, title, note')
        .eq('user_id', user.id),
      client.from('payment_cards').select('*').eq('user_id', user.id).order('is_default', { ascending: false }),
      client.from('debts').select('*').eq('user_id', user.id).order('due_date', { ascending: true }),
      client.from('debt_payments').select('*').eq('user_id', user.id).order('date', { ascending: false }),
      client.from('assets').select('*').eq('user_id', user.id).order('current_value', { ascending: false }),
      client.from('category_budgets').select('*').eq('user_id', user.id),
      client
        .from('notes')
        .select('*')
        .eq('user_id', user.id)
        .order('is_pinned', { ascending: false })
        .order('date', { ascending: false }),
      client.from('wishlists').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
    ]);

    const mappedPockets = (pocketsRes.data || []).map(mapPocketRow);
    const availableMonthsSet = new Set<string>();
    const yearlyTotals: Record<string, YearlySummary> = {};

    for (const row of txMetaRes.data || []) {
      const dateStr = typeof row.date === 'string' ? row.date : '';
      if (dateStr.length >= 7) {
        availableMonthsSet.add(dateStr.slice(0, 7));
      }
      if (dateStr.length >= 4) {
        const yearKey = dateStr.slice(0, 4);
        if (!yearlyTotals[yearKey]) {
          yearlyTotals[yearKey] = { income: 0, expense: 0 };
        }
        const isTransfer = isInternalPocketTransfer(row as unknown as Transaction, mappedPockets);
        if (!isTransfer) {
          const amt = Number(row.amount || 0);
          if (row.type === 'income') {
            yearlyTotals[yearKey].income += amt;
          } else if (row.type === 'expense') {
            yearlyTotals[yearKey].expense += amt;
          }
        }
      }
    }

    const payments = debtPaymentsRes.data || [];
    const res = NextResponse.json({
      pockets: mappedPockets,
      transactions: (txRecentRes.data || []).map(mapTransactionRow),
      availableMonths: Array.from(availableMonthsSet).sort().reverse(),
      yearlyTotals,
      syncWindowStart,
      cards: (cardsRes.data || []).map(mapCardRow),
      debts: (debtsRes.data || []).map((d) => mapDebtRow(d, payments)),
      assets: (assetsRes.data || []).map(mapAssetRow),
      budgets: (budgetsRes.data || []).map(mapBudgetRow),
      notes: (notesRes.data || []).map(mapNoteRow),
      wishlists: (wishlistsRes.data || []).map(mapWishlistRow),
    });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Finance sync error:', err);
    return NextResponse.json({ error: 'Sync failed' }, { status: 500 });
  }
}
