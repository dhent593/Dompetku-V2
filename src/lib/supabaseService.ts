import type {
  Transaction,
  UserProfile,
  PaymentCard,
  Pocket,
  DebtItem,
  AssetItem,
  CategoryBudget,
  NoteItem,
  WishlistItem,
  BatchImportRequest,
  BatchImportResult,
  YearlySummary,
} from '@/types';

async function apiFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface SyncPayload {
  pockets: Pocket[];
  transactions: Transaction[];
  availableMonths?: string[];
  yearlyTotals?: Record<string, YearlySummary>;
  syncWindowStart?: string;
  cards: PaymentCard[];
  debts: DebtItem[];
  assets: AssetItem[];
  budgets: CategoryBudget[];
  notes: NoteItem[];
  wishlists: WishlistItem[];
}

export class SupabaseService {
  // ========================================================
  // 1. AUTH & SESSION
  // ========================================================
  static async getSession(): Promise<{
    configured: boolean;
    authenticated: boolean;
    user: UserProfile | null;
  }> {
    try {
      return await apiFetch('/api/auth/session', { method: 'GET' });
    } catch {
      return { configured: false, authenticated: false, user: null };
    }
  }

  static async login(
    email: string,
    password: string
  ): Promise<{ success: boolean; isDemo?: boolean; user?: UserProfile; error?: string }> {
    try {
      return await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
    } catch (err: any) {
      return { success: false, error: err?.message || 'Gagal masuk. Silakan coba lagi.' };
    }
  }

  static async register(
    name: string,
    email: string,
    password: string
  ): Promise<{
    success: boolean;
    requiresConfirmation?: boolean;
    user?: UserProfile;
    error?: string;
  }> {
    try {
      return await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
    } catch (err: any) {
      return { success: false, error: err?.message || 'Pendaftaran gagal.' };
    }
  }

  static async logout(): Promise<void> {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error during logout
    }
  }

  static async updateProfile(
    updates: Partial<UserProfile>
  ): Promise<{ success: boolean; user?: UserProfile; error?: string }> {
    try {
      return await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
    } catch (err: any) {
      return { success: false, error: err?.message || 'Gagal memperbarui profil.' };
    }
  }

  static async verifyPin(pin: string): Promise<boolean> {
    try {
      const res = await apiFetch<{ valid: boolean }>('/api/security/pin', {
        method: 'POST',
        body: JSON.stringify({ action: 'verify', pin }),
      });
      return Boolean(res.valid);
    } catch {
      return false;
    }
  }

  static async setPin(
    newPin: string,
    oldPin?: string
  ): Promise<{ success: boolean; user?: UserProfile; error?: string }> {
    try {
      return await apiFetch('/api/security/pin', {
        method: 'POST',
        body: JSON.stringify({ action: 'set', newPin, oldPin }),
      });
    } catch (err: any) {
      return { success: false, error: err?.message || 'Gagal menyimpan mPIN.' };
    }
  }

  static async resetUserData(password: string): Promise<{ success: boolean; error?: string }> {
    try {
      return await apiFetch('/api/security/reset-database', {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
    } catch (err: any) {
      return { success: false, error: err?.message || 'Gagal mereset database.' };
    }
  }

  // ========================================================
  // 2. FULL SYNC
  // ========================================================
  static async syncAll(): Promise<SyncPayload | null> {
    try {
      return await apiFetch<SyncPayload>('/api/finance/sync', { method: 'GET' });
    } catch {
      return null;
    }
  }

  // ========================================================
  // 3. POCKETS
  // ========================================================
  static async createPocket(
    pocket: Omit<Pocket, 'id' | 'createdAt'>,
    initialTransaction?: Omit<Transaction, 'id' | 'pocketId' | 'pocketName'>
  ): Promise<{ pocket: Pocket; transaction: Transaction | null } | null> {
    try {
      return await apiFetch('/api/finance/pockets', {
        method: 'POST',
        body: JSON.stringify({ ...pocket, initialTransaction }),
      });
    } catch {
      return null;
    }
  }

  static async updatePocket(id: string, updates: Partial<Pocket>): Promise<boolean> {
    try {
      await apiFetch(`/api/finance/pockets/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      return true;
    } catch {
      return false;
    }
  }

  static async deletePocket(id: string, name?: string): Promise<boolean> {
    try {
      const qs = name ? `?name=${encodeURIComponent(name)}` : '';
      await apiFetch(`/api/finance/pockets/${encodeURIComponent(id)}${qs}`, {
        method: 'DELETE',
      });
      return true;
    } catch {
      return false;
    }
  }

  // ========================================================
  // 4. TRANSACTIONS
  // ========================================================
  static async fetchTransactionsByMonth(month: string): Promise<Transaction[] | null> {
    try {
      const res = await apiFetch<{ transactions: Transaction[] }>(
        `/api/finance/transactions?month=${encodeURIComponent(month)}`,
        { method: 'GET' }
      );
      return res.transactions || [];
    } catch {
      return null;
    }
  }

  static async fetchTransactionsByYear(year: string): Promise<Transaction[] | null> {
    try {
      const res = await apiFetch<{ transactions: Transaction[] }>(
        `/api/finance/transactions?year=${encodeURIComponent(year)}`,
        { method: 'GET' }
      );
      return res.transactions || [];
    } catch {
      return null;
    }
  }

  static async fetchAllTransactions(searchQuery?: string): Promise<Transaction[] | null> {
    try {
      const qs = searchQuery?.trim()
        ? `?q=${encodeURIComponent(searchQuery.trim())}`
        : '?all=true';
      const res = await apiFetch<{ transactions: Transaction[] }>(
        `/api/finance/transactions${qs}`,
        { method: 'GET' }
      );
      return res.transactions || [];
    } catch {
      return null;
    }
  }

  static async createTransaction(
    tx: Omit<Transaction, 'id'>
  ): Promise<{ transaction: Transaction; pockets: Pocket[] } | null> {
    try {
      return await apiFetch('/api/finance/transactions', {
        method: 'POST',
        body: JSON.stringify(tx),
      });
    } catch {
      return null;
    }
  }

  static async updateTransaction(
    id: string,
    updates: Partial<Omit<Transaction, 'id' | 'recipient'>> & { recipient?: string | null }
  ): Promise<{ transaction: Transaction; pockets: Pocket[] } | null> {
    try {
      return await apiFetch(`/api/finance/transactions/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
    } catch {
      return null;
    }
  }

  static async deleteTransaction(id: string): Promise<{ ok: boolean; pockets: Pocket[] } | null> {
    try {
      return await apiFetch(`/api/finance/transactions/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    } catch {
      return null;
    }
  }

  // ========================================================
  // 5. PAYMENT CARDS
  // ========================================================
  static async createCard(card: Omit<PaymentCard, 'id'>): Promise<PaymentCard | null> {
    try {
      const res = await apiFetch<{ card: PaymentCard }>('/api/finance/cards', {
        method: 'POST',
        body: JSON.stringify(card),
      });
      return res.card;
    } catch {
      return null;
    }
  }

  static async updateCard(id: string, updates: Partial<PaymentCard>): Promise<boolean> {
    try {
      await apiFetch(`/api/finance/cards/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      return true;
    } catch {
      return false;
    }
  }

  static async deleteCard(id: string): Promise<boolean> {
    try {
      await apiFetch(`/api/finance/cards/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      return true;
    } catch {
      return false;
    }
  }

  // ========================================================
  // 6. DEBTS & INSTALLMENTS
  // ========================================================
  static async createDebt(debt: Omit<DebtItem, 'id' | 'createdAt'>): Promise<DebtItem | null> {
    try {
      const res = await apiFetch<{ debt: DebtItem }>('/api/finance/debts', {
        method: 'POST',
        body: JSON.stringify(debt),
      });
      return res.debt;
    } catch {
      return null;
    }
  }

  static async updateDebt(id: string, updates: Partial<DebtItem>): Promise<boolean> {
    try {
      await apiFetch(`/api/finance/debts/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      return true;
    } catch {
      return false;
    }
  }

  static async payDebtInstallment(
    debtId: string,
    amount: number,
    pocketId?: string,
    date?: string,
    time?: string,
    timestamp?: number
  ): Promise<{ ok: boolean; transaction: Transaction | null; pockets: Pocket[] } | null> {
    try {
      return await apiFetch(`/api/finance/debts/${encodeURIComponent(debtId)}/pay`, {
        method: 'POST',
        body: JSON.stringify({ amount, pocketId, date, time, timestamp }),
      });
    } catch {
      return null;
    }
  }

  static async deleteDebt(
    id: string,
    refund = false
  ): Promise<{ ok: boolean; pockets?: Pocket[]; deletedTransactionIds?: string[] } | null> {
    try {
      const qs = refund ? '?refund=true' : '';
      const data = await apiFetch<{
        ok: boolean;
        pockets?: Pocket[];
        deletedTransactionIds?: string[];
      }>(`/api/finance/debts/${encodeURIComponent(id)}${qs}`, {
        method: 'DELETE',
      });
      return data;
    } catch {
      return null;
    }
  }

  // ========================================================
  // 7. ASSETS
  // ========================================================
  static async createAsset(asset: Omit<AssetItem, 'id' | 'createdAt'>): Promise<AssetItem | null> {
    try {
      const res = await apiFetch<{ asset: AssetItem }>('/api/finance/assets', {
        method: 'POST',
        body: JSON.stringify(asset),
      });
      return res.asset;
    } catch {
      return null;
    }
  }

  static async updateAsset(id: string, updates: Partial<AssetItem>): Promise<boolean> {
    try {
      await apiFetch(`/api/finance/assets/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      return true;
    } catch {
      return false;
    }
  }

  static async deleteAsset(
    id: string,
    refund = false
  ): Promise<{ ok: boolean; pockets?: Pocket[]; deletedTransactionIds?: string[] } | null> {
    try {
      const qs = refund ? '?refund=true' : '';
      const data = await apiFetch<{
        ok: boolean;
        pockets?: Pocket[];
        deletedTransactionIds?: string[];
      }>(`/api/finance/assets/${encodeURIComponent(id)}${qs}`, {
        method: 'DELETE',
      });
      return data;
    } catch {
      return null;
    }
  }

  // ========================================================
  // 8. BUDGETS
  // ========================================================
  static async saveBudget(category: string, monthlyLimit: number): Promise<boolean> {
    try {
      await apiFetch('/api/finance/budgets', {
        method: 'POST',
        body: JSON.stringify({ category, monthlyLimit }),
      });
      return true;
    } catch {
      return false;
    }
  }

  static async deleteBudget(category: string): Promise<boolean> {
    try {
      await apiFetch(`/api/finance/budgets?category=${encodeURIComponent(category)}`, {
        method: 'DELETE',
      });
      return true;
    } catch {
      return false;
    }
  }

  // ========================================================
  // 9. NOTES
  // ========================================================
  static async createNote(note: Omit<NoteItem, 'id' | 'createdAt'>): Promise<NoteItem | null> {
    try {
      const res = await apiFetch<{ note: NoteItem }>('/api/finance/notes', {
        method: 'POST',
        body: JSON.stringify(note),
      });
      return res.note;
    } catch {
      return null;
    }
  }

  static async updateNote(id: string, updates: Partial<NoteItem>): Promise<boolean> {
    try {
      await apiFetch(`/api/finance/notes/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      return true;
    } catch {
      return false;
    }
  }

  static async deleteNote(id: string): Promise<boolean> {
    try {
      await apiFetch(`/api/finance/notes/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      return true;
    } catch {
      return false;
    }
  }

  // ========================================================
  // 10. WISHLISTS
  // ========================================================
  static async createWishlist(
    wish: Omit<WishlistItem, 'id' | 'createdAt'>
  ): Promise<WishlistItem | null> {
    try {
      const res = await apiFetch<{ wishlist: WishlistItem }>('/api/finance/wishlists', {
        method: 'POST',
        body: JSON.stringify(wish),
      });
      return res.wishlist;
    } catch {
      return null;
    }
  }

  static async updateWishlist(id: string, updates: Partial<WishlistItem>): Promise<boolean> {
    try {
      await apiFetch(`/api/finance/wishlists/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      return true;
    } catch {
      return false;
    }
  }

  static async deleteWishlist(id: string): Promise<boolean> {
    try {
      await apiFetch(`/api/finance/wishlists/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      return true;
    } catch {
      return false;
    }
  }

  // ========================================================
  // 11. BATCH EXCEL / CSV IMPORT
  // ========================================================
  static async importData(payload: BatchImportRequest): Promise<BatchImportResult> {
    try {
      return await apiFetch<BatchImportResult>('/api/finance/import', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (err: any) {
      return {
        ok: false,
        error: err?.message || 'Gagal melakukan import data ke server.',
        importedCount: 0,
        createdPocketsCount: 0,
      };
    }
  }
}
