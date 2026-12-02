import { NextResponse } from 'next/server';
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

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const [
      pocketsRes,
      txRes,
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
        .order('date', { ascending: false })
        .order('created_at', { ascending: false }),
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

    const payments = debtPaymentsRes.data || [];
    const res = NextResponse.json({
      pockets: (pocketsRes.data || []).map(mapPocketRow),
      transactions: (txRes.data || []).map(mapTransactionRow),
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
