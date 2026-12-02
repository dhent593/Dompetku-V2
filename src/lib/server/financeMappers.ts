import type {
  Transaction,
  PaymentCard,
  Pocket,
  DebtItem,
  DebtPaymentRecord,
  AssetItem,
  CategoryBudget,
  NoteItem,
  WishlistItem,
} from '@/types';
import type { SupabaseClient } from '@supabase/supabase-js';
import { UUID_REGEX } from './supabaseServer';

export function mapPocketRow(p: Record<string, any>): Pocket {
  return {
    id: p.id,
    name: p.name,
    balance: Number(p.balance),
    targetAmount: Number(p.target_amount),
    color: p.color,
    iconName: p.icon_name,
    createdAt: new Date(p.created_at).getTime(),
    isAsset: Boolean(p.is_asset),
  };
}

export function mapTransactionRow(t: Record<string, any>): Transaction {
  return {
    id: t.id,
    title: t.title,
    category: t.category,
    amount: Number(t.amount),
    type: t.type,
    date: t.date,
    dateGroup: t.date_group || 'TODAY',
    time: t.time || '12:00 PM',
    timestamp: t.timestamp ? Number(t.timestamp) : new Date(t.created_at).getTime(),
    iconName: t.icon_name,
    cardNumber: t.card_number,
    recipient: t.recipient,
    note: t.note,
    pocketId: t.pocket_id || undefined,
    pocketName: t.pocket_name,
  };
}

export function mapCardRow(c: Record<string, any>): PaymentCard {
  return {
    id: c.id,
    bankName: c.bank_name,
    accountNumber: c.account_number,
    accountHolder: c.account_holder,
    cardHolder: c.card_holder,
    cardNumberMask: c.card_number_mask,
    cardExpiry: c.card_expiry,
    brand: c.brand,
    isDefault: c.is_default,
    colorGradient: c.color_gradient,
  };
}

export function mapDebtRow(d: Record<string, any>, payments: Record<string, any>[] = []): DebtItem {
  const debtPayments: DebtPaymentRecord[] = payments
    .filter((p) => p.debt_id === d.id)
    .map((p) => ({
      id: p.id,
      date: p.date,
      amount: Number(p.amount),
      pocketName: p.pocket_name,
    }));

  return {
    id: d.id,
    title: d.title,
    lender: d.lender,
    totalAmount: Number(d.total_amount),
    remainingAmount: Number(d.remaining_amount),
    dueDate: d.due_date,
    installmentCount: d.installment_count ?? undefined,
    paidInstallments: d.paid_installments ?? 0,
    status: d.status,
    reminderNotes: d.reminder_notes,
    createdAt: new Date(d.created_at).getTime(),
    paymentHistory: debtPayments,
  };
}

export function mapAssetRow(a: Record<string, any>): AssetItem {
  return {
    id: a.id,
    name: a.name,
    category: a.category,
    currentValue: Number(a.current_value),
    purchasePrice: Number(a.purchase_price),
    purchaseDate: a.purchase_date,
    notes: a.notes,
    createdAt: new Date(a.created_at).getTime(),
  };
}

export function mapBudgetRow(b: Record<string, any>): CategoryBudget {
  return {
    id: b.id,
    category: b.category,
    monthlyLimit: Number(b.monthly_limit),
  };
}

export function mapNoteRow(n: Record<string, any>): NoteItem {
  return {
    id: n.id,
    title: n.title,
    content: n.content,
    date: n.date,
    isPinned: n.is_pinned,
    tag: n.tag,
    createdAt: new Date(n.created_at).getTime(),
  };
}

export function mapWishlistRow(w: Record<string, any>): WishlistItem {
  return {
    id: w.id,
    title: w.title,
    estimatedPrice: Number(w.estimated_price),
    savedAmount: Number(w.saved_amount || 0),
    targetDate: w.target_date,
    priority: w.priority,
    status: w.status,
    note: w.note,
    pocketId: w.pocket_id,
    createdAt: new Date(w.created_at).getTime(),
  };
}

export async function fetchUserPockets(client: SupabaseClient, userId: string): Promise<Pocket[]> {
  const { data } = await client
    .from('pockets')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });
  return (data || []).map(mapPocketRow);
}

/**
 * Reconciles pocket balances after a transaction INSERT/UPDATE/DELETE so both
 * legacy triggers (which ignore transfer recipients or clamp mid-update) and
 * updated bidirectional triggers yield exact balances in PostgreSQL.
 */
export async function reconcilePocketBalances(
  client: SupabaseClient,
  userId: string,
  expectedBalances: Map<string, number>
): Promise<Pocket[]> {
  if (expectedBalances.size === 0) {
    return fetchUserPockets(client, userId);
  }

  const currentPockets = await fetchUserPockets(client, userId);
  const fixes: Promise<any>[] = [];

  for (const [pktId, expected] of Array.from(expectedBalances.entries())) {
    if (!UUID_REGEX.test(pktId)) continue;
    const actual = currentPockets.find((p) => p.id === pktId);
    const safeExpected = Math.max(0, expected);
    if (actual && Math.abs(actual.balance - safeExpected) > 0.001) {
      fixes.push(
        Promise.resolve(
          client
            .from('pockets')
            .update({ balance: safeExpected })
            .eq('id', pktId)
            .eq('user_id', userId)
        )
      );
      actual.balance = safeExpected;
    }
  }

  if (fixes.length > 0) {
    await Promise.all(fixes);
  }

  return currentPockets;
}
