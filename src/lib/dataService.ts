import { Transaction, UserProfile, CategorySummary, PaymentCard, Pocket, DebtItem, AssetItem, CategoryBudget, NoteItem, WishlistItem, BatchImportRequest, BatchImportResult } from '@/types';
import { INITIAL_USER, INITIAL_TRANSACTIONS, INITIAL_CARDS, INITIAL_POCKETS, INITIAL_DEBTS, INITIAL_ASSETS, INITIAL_BUDGETS, INITIAL_NOTES, INITIAL_WISHLISTS } from './dummyData';
import { computeTxDateGroup, computeTxTimestamp, getCategoryIconName, getLocalDateString, isInternalPocketTransfer } from './utils';

export const STARTER_POCKETS: Pocket[] = [];

export const EMPTY_USER: UserProfile = {
  id: '',
  name: '',
  email: '',
  avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
  cardNumberMask: '.... ----',
  cardExpiry: '--/--',
  balance: 0,
  totalBalance: 0,
  isOnline: false,
  biometricEnabled: false,
  pinEnabled: false,
  pinCreated: false,
  mPinHash: '',
};

const STORAGE_KEYS = {
  USER: 'mypocket_user_v1',
  LEGACY_REGISTERED_ACCOUNTS: 'mypocket_registered_accounts_v1',
  TRANSACTIONS: 'mypocket_transactions_v1',
  CARDS: 'mypocket_cards_v1',
  POCKETS: 'mypocket_pockets_v1',
  DEBTS: 'mypocket_debts_v1',
  ASSETS: 'mypocket_assets_v1',
  BUDGETS: 'mypocket_budgets_v1',
  NOTES: 'mypocket_notes_v1',
  WISHLISTS: 'mypocket_wishlists_v1',
  IS_LOGGED_IN: 'mypocket_auth_status_v1',
  IS_LOCKED: 'mypocket_is_locked_v1',
  BALANCE_CARD_COLOR: 'mypocket_balance_card_color_v1',
};

class DataService {
  private isBrowser(): boolean {
    return typeof window !== 'undefined';
  }

  isDemoUser(): boolean {
    if (!this.isBrowser()) return false;
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.USER);
      if (stored) {
        const u = JSON.parse(stored);
        return u?.email === 'smith@example.com';
      }
    } catch {}
    return false;
  }

  private getKey(baseKey: string): string {
    if (!this.isBrowser()) return baseKey;
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.USER);
      if (stored) {
        const u = JSON.parse(stored);
        if (u?.email && u.email !== 'smith@example.com') {
          const safeEmail = u.email.replace(/[^a-zA-Z0-9_]/g, '_');
          return `${baseKey}_${safeEmail}`;
        }
      }
    } catch {}
    return baseKey;
  }

  // --- Auth Session ---
  getAuthState(): boolean {
    if (!this.isBrowser()) return false;
    try {
      const state = localStorage.getItem(STORAGE_KEYS.IS_LOGGED_IN);
      return state === 'true';
    } catch {
      return false;
    }
  }

  setAuthState(isLoggedIn: boolean): void {
    if (!this.isBrowser()) return;
    try {
      localStorage.setItem(STORAGE_KEYS.IS_LOGGED_IN, isLoggedIn ? 'true' : 'false');
    } catch (e) {
      console.error('Failed to save auth state', e);
    }
  }

  getAppLocked(): boolean {
    if (!this.isBrowser()) return false;
    try {
      const state = sessionStorage.getItem(STORAGE_KEYS.IS_LOCKED);
      return state === 'true';
    } catch {
      return false;
    }
  }

  setAppLocked(isLocked: boolean): void {
    if (!this.isBrowser()) return;
    try {
      sessionStorage.setItem(STORAGE_KEYS.IS_LOCKED, isLocked ? 'true' : 'false');
    } catch (e) {
      console.error('Failed to save locked state', e);
    }
  }

  // --- User Profile ---
  getUser(): UserProfile {
    if (this.isBrowser()) {
      try {
        // Proactively remove legacy weak credential registry if present
        localStorage.removeItem(STORAGE_KEYS.LEGACY_REGISTERED_ACCOUNTS);
        const stored = localStorage.getItem(STORAGE_KEYS.USER);
        if (stored) {
          const user: UserProfile = JSON.parse(stored);
          const isDemo = user.email === 'smith@example.com';
          // Never expose mPIN hash in client storage for non-demo users
          user.mPinHash = isDemo ? (user.mPinHash || '1234') : '';
          if (!isDemo && !user.pinCreated) {
            user.pinEnabled = false;
            user.pinCreated = false;
          }
          const pockets = this.getPockets();
          const sumPockets = pockets.reduce((sum, p) => sum + p.balance, 0);
          const liquidPockets = pockets.filter((p) => !p.isAsset).reduce((sum, p) => sum + p.balance, 0);
          user.balance = liquidPockets;
          user.totalBalance = sumPockets;
          return user;
        }
      } catch (e) {
        console.error('Failed to load user profile from storage', e);
      }
    }
    return this.isDemoUser() ? { ...INITIAL_USER } : { ...EMPTY_USER };
  }

  saveUser(user: UserProfile): void {
    if (!this.isBrowser()) return;
    try {
      const isDemo = user.email === 'smith@example.com';
      // Strip mPinHash before saving to localStorage so PIN is never readable in DevTools
      const sanitizedUser: UserProfile = {
        ...user,
        mPinHash: isDemo ? user.mPinHash : '',
      };
      localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(sanitizedUser));
    } catch (e) {
      console.error('Failed to save user profile', e);
    }
  }

  // --- Transactions (CRUD) ---
  // READ
  getTransactions(): Transaction[] {
    if (!this.isBrowser()) {
      return (this.isDemoUser() ? INITIAL_TRANSACTIONS : []).map((t) => ({
        ...t,
        dateGroup: computeTxDateGroup(t.date),
      }));
    }
    try {
      const stored = localStorage.getItem(this.getKey(STORAGE_KEYS.TRANSACTIONS));
      if (stored) {
        const parsed: Transaction[] = JSON.parse(stored);
        return parsed
          .map((t) => ({
            ...t,
            dateGroup: computeTxDateGroup(t.date),
          }))
          .sort((a, b) => {
            const timeA = a.timestamp || (a.date ? new Date(`${a.date} ${a.time || '00:00'}`).getTime() : 0);
            const timeB = b.timestamp || (b.date ? new Date(`${b.date} ${b.time || '00:00'}`).getTime() : 0);
            return timeB - timeA;
          });
      }
    } catch (e) {
      console.error('Failed to load transactions from storage', e);
    }
    return (this.isDemoUser() ? INITIAL_TRANSACTIONS : [])
      .map((t) => ({
        ...t,
        dateGroup: computeTxDateGroup(t.date),
      }))
      .sort((a, b) => {
        const timeA = a.timestamp || (a.date ? new Date(`${a.date} ${a.time || '00:00'}`).getTime() : 0);
        const timeB = b.timestamp || (b.date ? new Date(`${b.date} ${b.time || '00:00'}`).getTime() : 0);
        return timeB - timeA;
      });
  }

  saveTransactions(transactions: Transaction[]): void {
    if (!this.isBrowser()) return;
    try {
      localStorage.setItem(this.getKey(STORAGE_KEYS.TRANSACTIONS), JSON.stringify(transactions));
    } catch (e) {
      console.error('Failed to save transactions', e);
    }
  }

  // CREATE
  addTransaction(newTx: Omit<Transaction, 'id' | 'timestamp'> & { timestamp?: number }): Transaction {
    const transactions = this.getTransactions();
    const pockets = this.getPockets();
    const isNonePocket = newTx.pocketId === 'none' || newTx.pocketId === 'manual';
    const pktId = isNonePocket
      ? undefined
      : newTx.pocketId || (pockets.length > 0 ? pockets[0].id : undefined);
    let pocketName = isNonePocket ? (newTx.pocketName || 'Pembayaran Manual') : newTx.pocketName;

    // Apply transaction to selected pocket
    if (pktId) {
      const pkt = pockets.find((p) => p.id === pktId);
      if (pkt) {
        if (newTx.type === 'income') {
          pkt.balance += newTx.amount;
        } else {
          pkt.balance = Math.max(0, pkt.balance - newTx.amount);
        }
        pocketName = pkt.name;
        this.savePockets(pockets);
      }
    }

    // Recalculate user balance as the sum of all liquid pockets
    const totalPockets = pockets.reduce((sum, p) => sum + p.balance, 0);
    const liquidPockets = pockets.filter((p) => !p.isAsset).reduce((sum, p) => sum + p.balance, 0);
    const user = this.getUser();
    user.balance = liquidPockets;
    user.totalBalance = totalPockets;
    this.saveUser(user);

    const created: Transaction = {
      ...newTx,
      pocketId: pktId,
      pocketName,
      id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      timestamp: newTx.timestamp || Date.now(),
    };

    const updated = [created, ...transactions].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    this.saveTransactions(updated);

    return created;
  }

  // Helper to resolve source and destination pockets for a transfer transaction
  resolveTransferPockets(
    tx: Transaction,
    pockets: Pocket[]
  ): { sourcePocket: Pocket | undefined; destPocket: Pocket | undefined } {
    const sourcePocket = pockets.find((p) => p.id === tx.pocketId);
    let destPocket: Pocket | undefined;

    // 1. Check if tx.recipient is set and matches pocket id or pocket name
    if (tx.recipient) {
      destPocket = pockets.find((p) => p.id === tx.recipient || p.name.toLowerCase() === tx.recipient?.toLowerCase());
    }

    // 2. Fallback: Parse target pocket name ONLY when title explicitly indicates Pindah Dana
    if (!destPocket && tx.title?.startsWith('Pindah Dana')) {
      let destName: string | undefined;
      if (tx.title.includes('→')) {
        destName = tx.title.split('→')[1]?.trim();
      } else if (tx.title.includes('->')) {
        destName = tx.title.split('->')[1]?.trim();
      } else if (tx.title.includes(' ke ')) {
        destName = tx.title.split(' ke ')[1]?.trim();
      }
      if (destName) {
        destPocket = pockets.find((p) => p.name.toLowerCase() === destName?.toLowerCase());
      }
    }

    // 3. Fallback: Parse from note (e.g. "Pindah dana dari Mandiri ke BRI")
    if (!destPocket && tx.note?.startsWith('Pindah dana dari ')) {
      const match = tx.note.match(/ke\s+([^,]+)$/i);
      if (match && match[1]) {
        const destName = match[1].trim();
        destPocket = pockets.find((p) => p.name.toLowerCase() === destName.toLowerCase());
      }
    }

    return { sourcePocket, destPocket };
  }

  private syncUserBalanceFromPockets(pockets: Pocket[]): void {
    const totalPockets = pockets.reduce((sum, p) => sum + p.balance, 0);
    const liquidPockets = pockets.filter((p) => !p.isAsset).reduce((sum, p) => sum + p.balance, 0);
    const user = this.getUser();
    user.balance = liquidPockets;
    user.totalBalance = totalPockets;
    this.saveUser(user);
  }

  simulateTransactionUpdate(
    existing: Transaction,
    updates: Partial<Omit<Transaction, 'id'>>,
    pockets: Pocket[]
  ): { valid: boolean; error?: string; updatedTx: Transaction; nextPockets: Pocket[] } {
    const nextPockets = pockets.map((p) => ({ ...p }));
    const wasInternalTransfer = isInternalPocketTransfer(existing, nextPockets);

    // 1. Revert existing transaction cleanly using exact arithmetic (no premature clamping)
    if (wasInternalTransfer) {
      const { sourcePocket: oldSource, destPocket: oldDest } = this.resolveTransferPockets(existing, nextPockets);
      if (oldSource) {
        oldSource.balance += existing.amount;
      }
      if (oldDest) {
        oldDest.balance -= existing.amount;
      }
    } else if (existing.pocketId) {
      const oldPkt = nextPockets.find((p) => p.id === existing.pocketId);
      if (oldPkt) {
        if (existing.type === 'income') {
          oldPkt.balance -= existing.amount;
        } else {
          oldPkt.balance += existing.amount;
        }
      }
    }

    // 2. Build updated transaction payload
    const nextDate = updates.date !== undefined ? updates.date : existing.date;
    const nextCategory = updates.category !== undefined ? updates.category : existing.category;
    const candidateRecipient = 'recipient' in updates ? updates.recipient : existing.recipient;
    const hasDestPocketMatch = Boolean(
      candidateRecipient &&
        nextPockets.some((p) => p.id === candidateRecipient || p.name.toLowerCase() === candidateRecipient.toLowerCase())
    );
    const willBeInternalTransfer =
      nextCategory === 'transfer' &&
      (hasDestPocketMatch || (wasInternalTransfer && !('recipient' in updates)));

    const nextType: Transaction['type'] = willBeInternalTransfer
      ? 'expense'
      : updates.type !== undefined
      ? updates.type
      : existing.type;

    const updatedTx: Transaction = {
      ...existing,
      ...updates,
      category: nextCategory,
      type: nextType,
      date: nextDate,
      dateGroup: computeTxDateGroup(nextDate),
      timestamp:
        updates.timestamp !== undefined
          ? updates.timestamp
          : updates.date !== undefined && updates.date !== existing.date
          ? computeTxTimestamp(nextDate, existing.timestamp)
          : existing.timestamp,
      iconName: getCategoryIconName(nextCategory, nextType),
    };

    if (!updatedTx.amount || updatedTx.amount <= 0 || isNaN(updatedTx.amount)) {
      return {
        valid: false,
        error: 'Nominal transaksi harus lebih besar dari 0.',
        updatedTx,
        nextPockets,
      };
    }

    // 3. Apply updated transaction cleanly (distinguishes internal pocket moves vs external transfer expenses/incomes)
    if (willBeInternalTransfer) {
      const newSourceId = 'pocketId' in updates ? updates.pocketId : existing.pocketId;
      const resolvedOld = this.resolveTransferPockets(existing, nextPockets);
      const newDestId = candidateRecipient || resolvedOld.destPocket?.id;

      const newSource = nextPockets.find((p) => p.id === newSourceId);
      const newDest = nextPockets.find((p) => p.id === newDestId || p.name.toLowerCase() === newDestId?.toLowerCase());

      if (!newSource || !newDest) {
        return {
          valid: false,
          error: 'Kantong asal dan kantong tujuan transfer harus valid.',
          updatedTx,
          nextPockets,
        };
      }
      if (newSource.id === newDest.id) {
        return {
          valid: false,
          error: 'Kantong asal dan kantong tujuan tidak boleh sama.',
          updatedTx,
          nextPockets,
        };
      }

      newSource.balance -= updatedTx.amount;
      newDest.balance += updatedTx.amount;

      updatedTx.pocketId = newSource.id;
      updatedTx.pocketName = newSource.name;
      updatedTx.recipient = newDest.id;

      if (!updates.title || updates.title.startsWith('Pindah Dana')) {
        updatedTx.title = `Pindah Dana: ${newSource.name} → ${newDest.name}`;
      }
    } else {
      updatedTx.recipient = undefined;
      const targetPocketId = 'pocketId' in updates ? updates.pocketId : existing.pocketId;
      const isNonePocket = !targetPocketId || targetPocketId === 'none' || targetPocketId === 'manual';

      if (isNonePocket) {
        updatedTx.pocketId = undefined;
        updatedTx.pocketName = updates.pocketName || 'Pembayaran Manual';
      } else {
        const targetPkt = nextPockets.find((p) => p.id === targetPocketId);
        if (targetPkt) {
          if (updatedTx.type === 'income') {
            targetPkt.balance += updatedTx.amount;
          } else {
            targetPkt.balance -= updatedTx.amount;
          }
          updatedTx.pocketId = targetPkt.id;
          updatedTx.pocketName = targetPkt.name;
        }
      }
    }

    // 4. Validate resulting balances are not negative
    for (const np of nextPockets) {
      const orig = pockets.find((p) => p.id === np.id);
      if (np.balance < 0 && (!orig || np.balance < orig.balance)) {
        return {
          valid: false,
          error: `Saldo kantong "${np.name}" tidak mencukupi untuk perubahan transaksi ini.`,
          updatedTx,
          nextPockets,
        };
      }
      if (np.balance < 0) {
        np.balance = 0;
      }
    }

    return { valid: true, updatedTx, nextPockets };
  }

  validateTransactionUpdate(
    id: string,
    updates: Partial<Omit<Transaction, 'id'>>
  ): { valid: boolean; error?: string } {
    const transactions = this.getTransactions();
    const existing = transactions.find((t) => t.id === id);
    if (!existing) return { valid: false, error: 'Transaksi tidak ditemukan.' };
    const pockets = this.getPockets();
    const res = this.simulateTransactionUpdate(existing, updates, pockets);
    return { valid: res.valid, error: res.error };
  }

  // UPDATE
  updateTransaction(id: string, updates: Partial<Omit<Transaction, 'id'>>): Transaction | null {
    const transactions = this.getTransactions();
    const index = transactions.findIndex((t) => t.id === id);
    if (index === -1) return null;

    const existing = transactions[index];
    const pockets = this.getPockets();
    const sim = this.simulateTransactionUpdate(existing, updates, pockets);
    if (!sim.valid) {
      return null;
    }

    this.savePockets(sim.nextPockets);
    this.syncUserBalanceFromPockets(sim.nextPockets);

    transactions[index] = sim.updatedTx;
    const sorted = transactions.sort((a, b) => {
      const timeA = a.timestamp || (a.date ? new Date(`${a.date} ${a.time || '00:00'}`).getTime() : 0);
      const timeB = b.timestamp || (b.date ? new Date(`${b.date} ${b.time || '00:00'}`).getTime() : 0);
      return timeB - timeA;
    });
    this.saveTransactions(sorted);

    return sim.updatedTx;
  }

  // DELETE
  deleteTransaction(id: string): boolean {
    const transactions = this.getTransactions();
    const target = transactions.find((t) => t.id === id);
    if (!target) return false;

    const remaining = transactions.filter((t) => t.id !== id);
    this.saveTransactions(remaining);

    // Revert balance on pockets
    const pockets = this.getPockets();
    if (isInternalPocketTransfer(target, pockets)) {
      // Bidirectional reversal for internal pocket transfers
      const { sourcePocket, destPocket } = this.resolveTransferPockets(target, pockets);
      if (sourcePocket) {
        sourcePocket.balance += target.amount; // Refund to source pocket
      }
      if (destPocket) {
        destPocket.balance = Math.max(0, destPocket.balance - target.amount); // Deduct from destination pocket
      }
      this.savePockets(pockets);
    } else if (target.pocketId) {
      const pkt = pockets.find((p) => p.id === target.pocketId);
      if (pkt) {
        if (target.type === 'income') {
          pkt.balance = Math.max(0, pkt.balance - target.amount);
        } else {
          pkt.balance += target.amount;
        }
        this.savePockets(pockets);
      }
    }

    this.syncUserBalanceFromPockets(pockets);
    return true;
  }

  // BATCH IMPORT (Excel / CSV migration)
  importTransactionsBatch(req: BatchImportRequest): BatchImportResult {
    if (!req.transactions || req.transactions.length === 0) {
      return { ok: false, error: 'Tidak ada baris transaksi untuk diimpor.', importedCount: 0, createdPocketsCount: 0 };
    }

    const pockets = this.getPockets().map((p) => ({ ...p }));
    const tempKeyToPocket = new Map<string, Pocket>();
    const newPocketsCreated: Pocket[] = [];

    const nowMs = Date.now();
    for (let i = 0; i < (req.newPockets || []).length; i++) {
      const np = req.newPockets[i];
      const existing = pockets.find((p) => p.name.trim().toLowerCase() === np.name.trim().toLowerCase());
      if (existing) {
        tempKeyToPocket.set(np.tempKey, existing);
        continue;
      }
      const safeInitial = Math.max(0, Math.round(Number(np.initialBalance) || 0));
      const created: Pocket = {
        id: `pkt_${nowMs}_${i}_${Math.random().toString(36).substring(2, 6)}`,
        name: np.name.trim(),
        balance: safeInitial,
        targetAmount: Math.max(safeInitial, 1000000),
        color: np.color || '#635BFF',
        iconName: np.iconName || 'Wallet',
        createdAt: nowMs + i,
        order: pockets.length,
        isAsset: Boolean(np.isAsset),
      };
      pockets.push(created);
      tempKeyToPocket.set(np.tempKey, created);
      newPocketsCreated.push(created);
    }

    const resolveRef = (ref?: string): Pocket | undefined => {
      if (!ref) return undefined;
      if (ref.startsWith('id:')) {
        const id = ref.slice(3);
        return pockets.find((p) => p.id === id);
      }
      if (ref.startsWith('new:')) {
        const key = ref.slice(4);
        return tempKeyToPocket.get(key);
      }
      return undefined;
    };

    const user = this.getUser();
    const createdTransactions: Transaction[] = [];

    for (let idx = 0; idx < req.transactions.length; idx++) {
      const item = req.transactions[idx];
      const amount = Math.round(Number(item.amount) || 0);
      if (!item.date || amount <= 0) {
        return {
          ok: false,
          error: `Baris #${idx + 1} (${item.title}) memiliki tanggal atau nominal tidak valid.`,
          importedCount: 0,
          createdPocketsCount: 0,
        };
      }

      const srcPocket = resolveRef(item.pocketRef);
      const dstPocket = resolveRef(item.recipientRef);
      const isInternal = Boolean(item.isInternalTransfer && srcPocket && dstPocket && srcPocket.id !== dstPocket.id);
      const txType: 'income' | 'expense' = isInternal ? 'expense' : item.type;

      if (req.adjustPocketBalances) {
        if (isInternal && srcPocket && dstPocket) {
          srcPocket.balance -= amount;
          dstPocket.balance += amount;
        } else if (srcPocket) {
          if (txType === 'income') {
            srcPocket.balance += amount;
          } else {
            srcPocket.balance -= amount;
          }
        }
      }

      const parts = item.date.split('-');
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const noonDate = new Date(year, month, day, 12, 0, 0, 0);
      const ts = (!isNaN(noonDate.getTime()) ? noonDate.getTime() : nowMs) + idx * 1000;

      createdTransactions.push({
        id: `tx_imp_${nowMs}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
        title: item.title.trim() || (txType === 'income' ? 'Pemasukan' : 'Pengeluaran'),
        category: isInternal ? 'transfer' : item.category,
        amount,
        type: txType,
        date: item.date,
        dateGroup: computeTxDateGroup(item.date),
        time: '12:00 PM',
        timestamp: ts,
        iconName: getCategoryIconName(isInternal ? 'transfer' : item.category, txType),
        cardNumber: user.cardNumberMask,
        note: item.note?.trim() || '',
        pocketId: srcPocket?.id,
        pocketName: srcPocket ? srcPocket.name : 'Pembayaran Manual',
        recipient: isInternal && dstPocket ? dstPocket.id : undefined,
      });
    }

    if (req.adjustPocketBalances) {
      for (const pkt of pockets) {
        if (pkt.balance < 0) {
          return {
            ok: false,
            error: `Saldo kantong "${pkt.name}" menjadi minus (${pkt.balance.toLocaleString('id-ID')}). Tambahkan Saldo Awal atau pilih mode Hanya Impor Riwayat.`,
            importedCount: 0,
            createdPocketsCount: 0,
          };
        }
        if (pkt.balance > pkt.targetAmount) {
          pkt.targetAmount = pkt.balance;
        }
      }
    }

    const existingTxs = this.getTransactions();
    const mergedTxs = [...createdTransactions, ...existingTxs].sort((a, b) => {
      const timeA = a.timestamp || (a.date ? new Date(`${a.date} ${a.time || '00:00'}`).getTime() : 0);
      const timeB = b.timestamp || (b.date ? new Date(`${b.date} ${b.time || '00:00'}`).getTime() : 0);
      return timeB - timeA;
    });

    this.savePockets(pockets);
    this.saveTransactions(mergedTxs);
    this.syncUserBalanceFromPockets(pockets);

    return {
      ok: true,
      importedCount: createdTransactions.length,
      createdPocketsCount: newPocketsCreated.length,
      pockets,
      transactions: mergedTxs,
    };
  }

  // --- Payment Cards (CRUD) ---
  getCards(): PaymentCard[] {
    if (!this.isBrowser()) return this.isDemoUser() ? INITIAL_CARDS : [];
    try {
      const stored = localStorage.getItem(this.getKey(STORAGE_KEYS.CARDS));
      if (stored) return JSON.parse(stored);
    } catch {
      // fallback
    }
    return this.isDemoUser() ? INITIAL_CARDS : [];
  }

  saveCards(cards: PaymentCard[]): void {
    if (!this.isBrowser()) return;
    try {
      localStorage.setItem(this.getKey(STORAGE_KEYS.CARDS), JSON.stringify(cards));
    } catch (e) {
      console.error('Failed to save cards', e);
    }
  }

  addCard(cardData: Omit<PaymentCard, 'id'>): PaymentCard {
    const cards = this.getCards();
    const newCard: PaymentCard = {
      ...cardData,
      id: `card_${Date.now()}`,
    };
    if (newCard.isDefault) {
      cards.forEach((c) => (c.isDefault = false));
      // update user card mask
      const user = this.getUser();
      user.cardNumberMask = newCard.cardNumberMask;
      user.cardExpiry = newCard.cardExpiry || '12/28';
      this.saveUser(user);
    }
    const updated = [...cards, newCard];
    this.saveCards(updated);
    return newCard;
  }

  updateCard(id: string, updates: Partial<Omit<PaymentCard, 'id'>>): PaymentCard | null {
    const cards = this.getCards();
    const index = cards.findIndex((c) => c.id === id);
    if (index === -1) return null;
    cards[index] = { ...cards[index], ...updates };
    if (cards[index].isDefault && cards[index].cardNumberMask) {
      const user = this.getUser();
      user.cardNumberMask = cards[index].cardNumberMask;
      if (cards[index].cardExpiry) user.cardExpiry = cards[index].cardExpiry;
      this.saveUser(user);
    }
    this.saveCards(cards);
    return cards[index];
  }

  deleteCard(id: string): boolean {
    const cards = this.getCards();
    const remaining = cards.filter((c) => c.id !== id);
    if (remaining.length === 0) return false; // keep at least one
    if (cards.find((c) => c.id === id)?.isDefault) {
      remaining[0].isDefault = true;
      const user = this.getUser();
      user.cardNumberMask = remaining[0].cardNumberMask;
      user.cardExpiry = remaining[0].cardExpiry || '12/28';
      this.saveUser(user);
    }
    this.saveCards(remaining);
    return true;
  }

  setDefaultCard(id: string): void {
    const cards = this.getCards();
    cards.forEach((c) => {
      c.isDefault = c.id === id;
      if (c.isDefault) {
        const user = this.getUser();
        user.cardNumberMask = c.cardNumberMask;
        user.cardExpiry = c.cardExpiry || '12/28';
        this.saveUser(user);
      }
    });
    this.saveCards(cards);
  }

  // --- Pockets (Kantong Saya) CRUD ---
  getPockets(): Pocket[] {
    if (!this.isBrowser()) return this.isDemoUser() ? INITIAL_POCKETS : [];
    try {
      const stored = localStorage.getItem(this.getKey(STORAGE_KEYS.POCKETS));
      if (stored !== null) return JSON.parse(stored);
    } catch (e) {
      console.error('Failed to load pockets', e);
    }
    return this.isDemoUser() ? INITIAL_POCKETS : [];
  }

  savePockets(pockets: Pocket[]): void {
    if (!this.isBrowser()) return;
    try {
      localStorage.setItem(this.getKey(STORAGE_KEYS.POCKETS), JSON.stringify(pockets));
    } catch (e) {
      console.error('Failed to save pockets', e);
    }
  }

  addPocket(data: Omit<Pocket, 'id' | 'createdAt'>): Pocket {
    const pockets = this.getPockets();
    const newPocket: Pocket = {
      ...data,
      id: `pkt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      createdAt: Date.now(),
    };

    const updated = [...pockets, newPocket];
    this.savePockets(updated);

    const totalPockets = updated.reduce((sum, p) => sum + p.balance, 0);
    const liquidPockets = updated.filter((p) => !p.isAsset).reduce((sum, p) => sum + p.balance, 0);
    const user = this.getUser();
    user.balance = liquidPockets;
    user.totalBalance = totalPockets;
    this.saveUser(user);

    // If initial deposit was set, record an income transaction for financial history
    if (newPocket.balance > 0) {
      const transactions = this.getTransactions();
      const localDate = getLocalDateString();
      const tx: Transaction = {
        id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        title: `Setoran Awal: ${newPocket.name}`,
        category: 'other',
        amount: newPocket.balance,
        type: 'income',
        date: localDate,
        dateGroup: computeTxDateGroup(localDate),
        time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        timestamp: Date.now(),
        note: `Saldo awal pembukaan kantong ${newPocket.name}`,
        pocketId: newPocket.id,
        pocketName: newPocket.name,
      };
      transactions.unshift(tx);
      this.saveTransactions(transactions);
    }

    return newPocket;
  }

  updatePocket(id: string, updates: Partial<Omit<Pocket, 'id' | 'createdAt'>>): Pocket | null {
    const pockets = this.getPockets();
    const index = pockets.findIndex((p) => p.id === id);
    if (index === -1) return null;

    pockets[index] = {
      ...pockets[index],
      ...updates,
    };

    this.savePockets(pockets);

    const totalPockets = pockets.reduce((sum, p) => sum + p.balance, 0);
    const liquidPockets = pockets.filter((p) => !p.isAsset).reduce((sum, p) => sum + p.balance, 0);
    const user = this.getUser();
    user.balance = liquidPockets;
    user.totalBalance = totalPockets;
    this.saveUser(user);

    return pockets[index];
  }

  deletePocket(id: string): boolean {
    const pockets = this.getPockets();
    const target = pockets.find((p) => p.id === id);
    if (!target || target.balance > 0) {
      return false;
    }

    const remaining = pockets.filter((p) => p.id !== id);
    this.savePockets(remaining);

    const totalPockets = remaining.reduce((sum, p) => sum + p.balance, 0);
    const liquidPockets = remaining.filter((p) => !p.isAsset).reduce((sum, p) => sum + p.balance, 0);
    const user = this.getUser();
    user.balance = liquidPockets;
    user.totalBalance = totalPockets;
    this.saveUser(user);

    return true;
  }

  transferBetweenPockets(
    fromPocketId: string,
    toPocketId: string,
    amount: number,
    customNote?: string,
    customDate?: string
  ): Transaction | null {
    if (fromPocketId === toPocketId || amount <= 0) return null;
    const pockets = this.getPockets();
    const sourcePocket = pockets.find((p) => p.id === fromPocketId);
    const destPocket = pockets.find((p) => p.id === toPocketId);

    if (!sourcePocket || !destPocket) return null;
    if (sourcePocket.balance < amount) return null;

    sourcePocket.balance -= amount;
    destPocket.balance += amount;

    this.savePockets(pockets);
    this.syncUserBalanceFromPockets(pockets);

    // Record neutral fund transfer transaction
    const localDate = customDate || getLocalDateString();
    const tx: Transaction = {
      id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      title: `Pindah Dana: ${sourcePocket.name} → ${destPocket.name}`,
      category: 'transfer',
      amount,
      type: 'expense',
      date: localDate,
      dateGroup: computeTxDateGroup(localDate),
      time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      timestamp: computeTxTimestamp(localDate),
      iconName: 'ArrowRightLeft',
      note: customNote?.trim() ? customNote.trim() : `Pindah dana dari ${sourcePocket.name} ke ${destPocket.name}`,
      pocketId: sourcePocket.id,
      pocketName: sourcePocket.name,
      recipient: destPocket.id,
    };

    const transactions = this.getTransactions();
    transactions.unshift(tx);
    const sorted = transactions.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    this.saveTransactions(sorted);

    return tx;
  }

  // --- Debts & Installments (CRUD + Pay via Pocket) ---
  getDebts(): DebtItem[] {
    if (!this.isBrowser()) return this.isDemoUser() ? INITIAL_DEBTS : [];
    try {
      const stored = localStorage.getItem(this.getKey(STORAGE_KEYS.DEBTS));
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.error('Failed to load debts from storage', e);
    }
    return this.isDemoUser() ? INITIAL_DEBTS : [];
  }

  saveDebts(debts: DebtItem[]): void {
    if (!this.isBrowser()) return;
    try {
      localStorage.setItem(this.getKey(STORAGE_KEYS.DEBTS), JSON.stringify(debts));
    } catch (e) {
      console.error('Failed to save debts', e);
    }
  }

  addDebt(debt: Omit<DebtItem, 'id' | 'createdAt'>): DebtItem {
    const debts = this.getDebts();
    const newDebt: DebtItem = {
      ...debt,
      id: `debt_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      createdAt: Date.now(),
      status: debt.status || 'active',
      paymentHistory: debt.paymentHistory || [],
    };
    debts.unshift(newDebt);
    this.saveDebts(debts);
    return newDebt;
  }

  updateDebt(id: string, updates: Partial<Omit<DebtItem, 'id' | 'createdAt'>>): DebtItem | null {
    const debts = this.getDebts();
    const index = debts.findIndex((d) => d.id === id);
    if (index === -1) return null;

    debts[index] = { ...debts[index], ...updates };
    this.saveDebts(debts);
    return debts[index];
  }

  deleteDebt(id: string, refundPayments = false): boolean {
    const debts = this.getDebts();
    const target = debts.find((d) => d.id === id);
    if (!target) return false;

    const filtered = debts.filter((d) => d.id !== id);
    this.saveDebts(filtered);

    if (refundPayments) {
      const txs = this.getTransactions();
      const usedTxIds = new Set<string>();
      const history = target.paymentHistory || [];

      if (history.length > 0) {
        let manualPocketsAdjusted = false;
        const pockets = this.getPockets();

        for (const payment of history) {
          const match =
            txs.find(
              (tx) =>
                !usedTxIds.has(tx.id) &&
                tx.title === `Cicilan: ${target.title}` &&
                tx.category === 'bill' &&
                tx.type === 'expense' &&
                tx.amount === payment.amount &&
                tx.date === payment.date
            ) ||
            txs.find(
              (tx) =>
                !usedTxIds.has(tx.id) &&
                tx.title === `Cicilan: ${target.title}` &&
                tx.category === 'bill' &&
                tx.type === 'expense' &&
                tx.amount === payment.amount
            );

          if (match) {
            usedTxIds.add(match.id);
            this.deleteTransaction(match.id);
          } else if (
            payment.pocketName &&
            !payment.pocketName.toLowerCase().includes('manual')
          ) {
            const pkt = pockets.find(
              (p) => p.name.toLowerCase() === payment.pocketName.toLowerCase()
            );
            if (pkt) {
              pkt.balance += payment.amount;
              manualPocketsAdjusted = true;
            }
          }
        }

        if (manualPocketsAdjusted) {
          this.savePockets(pockets);
          this.syncUserBalanceFromPockets(pockets);
        }
      } else if ((target.paidInstallments || 0) > 0) {
        const matchingTxs = txs
          .filter(
            (tx) =>
              tx.title === `Cicilan: ${target.title}` &&
              tx.category === 'bill' &&
              tx.type === 'expense' &&
              (!target.lender || !tx.note || tx.note.includes(target.lender))
          )
          .slice(0, target.paidInstallments);

        for (const tx of matchingTxs) {
          this.deleteTransaction(tx.id);
        }
      }
    }

    return true;
  }

  payDebtInstallment(debtId: string, amount: number, pocketId?: string, debtTitle?: string): boolean {
    if (amount <= 0) return false;
    const debts = this.getDebts();
    // 1. Match by exact id
    let debt = debts.find((d) => d.id === debtId);
    // 2. Match by title if id mismatch (e.g. Supabase UUID vs local id)
    if (!debt && debtTitle) {
      debt = debts.find((d) => d.title.toLowerCase() === debtTitle.toLowerCase() && d.remainingAmount > 0);
    }
    // 3. Fallback matching in case debtId is Supabase UUID while localStorage has temporary debt_ ID
    if (!debt) {
      debt = debts.find((d) => d.remainingAmount > 0 && (d.id.includes(debtId) || debtId.includes(d.id)));
    }
    if (!debt || debt.remainingAmount <= 0) return false;

    const actualPay = Math.min(amount, debt.remainingAmount);
    const isManualPay = !pocketId || pocketId === 'none' || pocketId === 'manual';
    let pocketName = 'Pembayaran Manual';

    if (!isManualPay) {
      const pockets = this.getPockets();
      const pocket = pockets.find((p) => p.id === pocketId);
      if (!pocket || pocket.balance < actualPay) return false;
      pocketName = pocket.name;
    }

    // Update debt
    debt.remainingAmount -= actualPay;
    debt.paidInstallments = (debt.paidInstallments || 0) + 1;
    if (debt.remainingAmount <= 0) {
      debt.status = 'paid_off';
    }

    const todayStr = getLocalDateString();
    const newHistory = debt.paymentHistory || [];
    newHistory.unshift({
      id: `dp_${Date.now()}`,
      date: todayStr,
      amount: actualPay,
      pocketName: isManualPay ? 'Pembayaran Manual / Tunai' : pocketName,
    });
    debt.paymentHistory = newHistory;
    this.saveDebts(debts);

    // Record expense transaction (addTransaction will deduct from pocket only if pocketId !== 'none')
    this.addTransaction({
      title: `Cicilan: ${debt.title}`,
      category: 'bill',
      amount: actualPay,
      type: 'expense',
      date: todayStr,
      dateGroup: computeTxDateGroup(todayStr),
      time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      note: isManualPay
        ? `Bayar cicilan ke ${debt.lender} (Manual / Tanpa Kantong)`
        : `Bayar cicilan ke ${debt.lender} via kantong ${pocketName}`,
      pocketId: isManualPay ? 'none' : pocketId,
      pocketName: isManualPay ? 'Pembayaran Manual' : pocketName,
    });

    return true;
  }

  // --- Assets (CRUD) ---
  getAssets(): AssetItem[] {
    if (!this.isBrowser()) return this.isDemoUser() ? INITIAL_ASSETS : [];
    try {
      const stored = localStorage.getItem(this.getKey(STORAGE_KEYS.ASSETS));
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.error('Failed to load assets from storage', e);
    }
    return this.isDemoUser() ? INITIAL_ASSETS : [];
  }

  saveAssets(assets: AssetItem[]): void {
    if (!this.isBrowser()) return;
    try {
      localStorage.setItem(this.getKey(STORAGE_KEYS.ASSETS), JSON.stringify(assets));
    } catch (e) {
      console.error('Failed to save assets', e);
    }
  }

  addAsset(asset: Omit<AssetItem, 'id' | 'createdAt'>): AssetItem {
    const assets = this.getAssets();
    const newAsset: AssetItem = {
      ...asset,
      id: `ast_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      createdAt: Date.now(),
    };
    assets.unshift(newAsset);
    this.saveAssets(assets);

    // If funded from a pocket, deduct pocket balance and record expense transaction
    if (asset.pocketId && asset.pocketId !== 'none') {
      const pockets = this.getPockets();
      const pocket = pockets.find((p) => p.id === asset.pocketId);
      if (pocket && newAsset.purchasePrice > 0) {
        this.addTransaction({
          title: `Beli Aset: ${newAsset.name}`,
          category: 'investment',
          amount: newAsset.purchasePrice,
          type: 'expense',
          date: newAsset.purchaseDate || getLocalDateString(),
          dateGroup: computeTxDateGroup(newAsset.purchaseDate || getLocalDateString()),
          time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
          note: newAsset.notes
            ? `Beli aset ${newAsset.name}: ${newAsset.notes}`
            : `Pembelian aset portofolio (${newAsset.category}) via ${pocket.name}`,
          pocketId: asset.pocketId,
          pocketName: pocket.name,
        });
      }
    }

    return newAsset;
  }

  updateAsset(id: string, updates: Partial<Omit<AssetItem, 'id' | 'createdAt'>>): AssetItem | null {
    const assets = this.getAssets();
    const index = assets.findIndex((a) => a.id === id);
    if (index === -1) return null;

    assets[index] = { ...assets[index], ...updates };
    this.saveAssets(assets);
    return assets[index];
  }

  deleteAsset(id: string, refundToPocket = false): boolean {
    const assets = this.getAssets();
    const target = assets.find((a) => a.id === id);
    if (!target) return false;

    const filtered = assets.filter((a) => a.id !== id);
    this.saveAssets(filtered);

    if (refundToPocket) {
      const txs = this.getTransactions();
      const match =
        txs.find(
          (tx) =>
            tx.title === `Beli Aset: ${target.name}` &&
            tx.category === 'investment' &&
            tx.type === 'expense' &&
            tx.amount === target.purchasePrice &&
            (!target.purchaseDate || tx.date === target.purchaseDate)
        ) ||
        txs.find(
          (tx) =>
            tx.title === `Beli Aset: ${target.name}` &&
            tx.category === 'investment' &&
            tx.type === 'expense'
        );

      if (match) {
        this.deleteTransaction(match.id);
      } else if (target.pocketId && target.pocketId !== 'none' && target.purchasePrice > 0) {
        const pockets = this.getPockets();
        const pkt = pockets.find((p) => p.id === target.pocketId);
        if (pkt) {
          pkt.balance += target.purchasePrice;
          this.savePockets(pockets);
          this.syncUserBalanceFromPockets(pockets);
        }
      }
    }

    return true;
  }

  // --- Category Budgets ---
  getBudgets(): CategoryBudget[] {
    if (!this.isBrowser()) return this.isDemoUser() ? INITIAL_BUDGETS : [];
    try {
      const stored = localStorage.getItem(this.getKey(STORAGE_KEYS.BUDGETS));
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.error('Failed to load budgets from storage', e);
    }
    return this.isDemoUser() ? INITIAL_BUDGETS : [];
  }

  saveBudgets(budgets: CategoryBudget[]): void {
    if (!this.isBrowser()) return;
    try {
      localStorage.setItem(this.getKey(STORAGE_KEYS.BUDGETS), JSON.stringify(budgets));
    } catch (e) {
      console.error('Failed to save budgets', e);
    }
  }

  setCategoryBudget(category: Transaction['category'], monthlyLimit: number): CategoryBudget {
    const budgets = this.getBudgets();
    const index = budgets.findIndex((b) => b.category === category);
    if (index !== -1) {
      budgets[index].monthlyLimit = monthlyLimit;
      this.saveBudgets(budgets);
      return budgets[index];
    } else {
      const newBudget: CategoryBudget = {
        id: `bdg_${Date.now()}`,
        category,
        monthlyLimit,
      };
      budgets.push(newBudget);
      this.saveBudgets(budgets);
      return newBudget;
    }
  }

  deleteCategoryBudget(category: Transaction['category']): boolean {
    const budgets = this.getBudgets();
    const filtered = budgets.filter((b) => b.category !== category);
    if (filtered.length === budgets.length) return false;
    this.saveBudgets(filtered);
    return true;
  }

  // --- Financial Notes (CRUD) ---
  getNotes(): NoteItem[] {
    if (!this.isBrowser()) return this.isDemoUser() ? INITIAL_NOTES : [];
    try {
      const stored = localStorage.getItem(this.getKey(STORAGE_KEYS.NOTES));
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.error('Failed to load notes from storage', e);
    }
    return this.isDemoUser() ? INITIAL_NOTES : [];
  }

  saveNotes(notes: NoteItem[]): void {
    if (!this.isBrowser()) return;
    try {
      localStorage.setItem(this.getKey(STORAGE_KEYS.NOTES), JSON.stringify(notes));
    } catch (e) {
      console.error('Failed to save notes', e);
    }
  }

  addNote(note: Omit<NoteItem, 'id' | 'createdAt'>): NoteItem {
    const notes = this.getNotes();
    const newNote: NoteItem = {
      ...note,
      id: `note_${Date.now()}`,
      createdAt: Date.now(),
    };
    notes.unshift(newNote);
    this.saveNotes(notes);
    return newNote;
  }

  updateNote(id: string, updates: Partial<Omit<NoteItem, 'id' | 'createdAt'>>): NoteItem | null {
    const notes = this.getNotes();
    const index = notes.findIndex((n) => n.id === id);
    if (index === -1) return null;
    notes[index] = { ...notes[index], ...updates };
    this.saveNotes(notes);
    return notes[index];
  }

  deleteNote(id: string): boolean {
    const notes = this.getNotes();
    const filtered = notes.filter((n) => n.id !== id);
    if (filtered.length === notes.length) return false;
    this.saveNotes(filtered);
    return true;
  }

  // --- Wishlist Items (CRUD) ---
  getWishlists(): WishlistItem[] {
    if (!this.isBrowser()) return this.isDemoUser() ? INITIAL_WISHLISTS : [];
    try {
      const stored = localStorage.getItem(this.getKey(STORAGE_KEYS.WISHLISTS));
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.error('Failed to load wishlists from storage', e);
    }
    return this.isDemoUser() ? INITIAL_WISHLISTS : [];
  }

  saveWishlists(wishlists: WishlistItem[]): void {
    if (!this.isBrowser()) return;
    try {
      localStorage.setItem(this.getKey(STORAGE_KEYS.WISHLISTS), JSON.stringify(wishlists));
    } catch (e) {
      console.error('Failed to save wishlists', e);
    }
  }

  addWishlistItem(item: Omit<WishlistItem, 'id' | 'createdAt'>): WishlistItem {
    const wishlists = this.getWishlists();
    const newItem: WishlistItem = {
      ...item,
      id: `wsh_${Date.now()}`,
      createdAt: Date.now(),
    };
    wishlists.unshift(newItem);
    this.saveWishlists(wishlists);
    return newItem;
  }

  updateWishlistItem(id: string, updates: Partial<Omit<WishlistItem, 'id' | 'createdAt'>>): WishlistItem | null {
    const wishlists = this.getWishlists();
    const index = wishlists.findIndex((w) => w.id === id);
    if (index === -1) {
      const fallback = INITIAL_WISHLISTS.find((w) => w.id === id);
      if (fallback) {
        const updated = { ...fallback, ...updates };
        wishlists.push(updated);
        this.saveWishlists(wishlists);
        return updated;
      }
      return null;
    }
    wishlists[index] = { ...wishlists[index], ...updates };
    this.saveWishlists(wishlists);
    return wishlists[index];
  }

  deleteWishlistItem(id: string): boolean {
    const wishlists = this.getWishlists();
    const filtered = wishlists.filter((w) => w.id !== id);
    this.saveWishlists(filtered);
    return true;
  }

  // --- Balance Card Color Theme ---
  getBalanceCardColor(): string {
    if (!this.isBrowser()) return 'default';
    try {
      const color = localStorage.getItem(this.getKey(STORAGE_KEYS.BALANCE_CARD_COLOR));
      return color || 'default';
    } catch {
      return 'default';
    }
  }

  saveBalanceCardColor(color: string): void {
    if (!this.isBrowser()) return;
    try {
      localStorage.setItem(this.getKey(STORAGE_KEYS.BALANCE_CARD_COLOR), color);
    } catch (e) {
      console.error('Failed to save balance card color', e);
    }
  }

  // --- Reset & Clear Methods ---
  clearUserData(email?: string): void {
    if (!this.isBrowser()) return;
    const targetEmail = email || this.getUser().email;
    if (targetEmail && targetEmail !== 'smith@example.com') {
      const safeEmail = targetEmail.replace(/[^a-zA-Z0-9_]/g, '_');
      localStorage.removeItem(`${STORAGE_KEYS.TRANSACTIONS}_${safeEmail}`);
      localStorage.removeItem(`${STORAGE_KEYS.POCKETS}_${safeEmail}`);
      localStorage.removeItem(`${STORAGE_KEYS.CARDS}_${safeEmail}`);
      localStorage.removeItem(`${STORAGE_KEYS.DEBTS}_${safeEmail}`);
      localStorage.removeItem(`${STORAGE_KEYS.ASSETS}_${safeEmail}`);
      localStorage.removeItem(`${STORAGE_KEYS.BUDGETS}_${safeEmail}`);
      localStorage.removeItem(`${STORAGE_KEYS.NOTES}_${safeEmail}`);
      localStorage.removeItem(`${STORAGE_KEYS.WISHLISTS}_${safeEmail}`);
      localStorage.removeItem(`${STORAGE_KEYS.BALANCE_CARD_COLOR}_${safeEmail}`);
    } else {
      this.resetToDefaults();
    }
  }

  clearSensitiveSessionData(email?: string): void {
    if (!this.isBrowser()) return;
    const targetEmail = email || this.getUser().email;
    this.clearUserData(targetEmail);
    localStorage.removeItem(STORAGE_KEYS.USER);
    localStorage.removeItem(STORAGE_KEYS.IS_LOGGED_IN);
    localStorage.removeItem(STORAGE_KEYS.LEGACY_REGISTERED_ACCOUNTS);
    sessionStorage.removeItem(STORAGE_KEYS.IS_LOCKED);
  }

  resetToDefaults(): void {
    if (!this.isBrowser()) return;
    localStorage.removeItem(STORAGE_KEYS.USER);
    localStorage.removeItem(STORAGE_KEYS.LEGACY_REGISTERED_ACCOUNTS);
    localStorage.removeItem(STORAGE_KEYS.TRANSACTIONS);
    localStorage.removeItem(STORAGE_KEYS.CARDS);
    localStorage.removeItem(STORAGE_KEYS.POCKETS);
    localStorage.removeItem(STORAGE_KEYS.DEBTS);
    localStorage.removeItem(STORAGE_KEYS.ASSETS);
    localStorage.removeItem(STORAGE_KEYS.BUDGETS);
    localStorage.removeItem(STORAGE_KEYS.NOTES);
    localStorage.removeItem(STORAGE_KEYS.WISHLISTS);
    localStorage.removeItem(STORAGE_KEYS.BALANCE_CARD_COLOR);
    localStorage.removeItem(STORAGE_KEYS.IS_LOGGED_IN);
    sessionStorage.removeItem(STORAGE_KEYS.IS_LOCKED);
  }
}

export const dataService = new DataService();
