'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  Transaction,
  CategorySummary,
  NavTab,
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
import { dataService } from '@/lib/dataService';
import { computeTxDateGroup, getCategoryIconName, getLocalDateString, matchesTransactionSearch } from '@/lib/utils';
import {
  CATEGORY_SUMMARIES,
  INITIAL_TRANSACTIONS,
  INITIAL_CARDS,
  INITIAL_POCKETS,
  INITIAL_DEBTS,
  INITIAL_ASSETS,
  INITIAL_BUDGETS,
  INITIAL_NOTES,
  INITIAL_WISHLISTS,
} from '@/lib/dummyData';
import { useAuth } from './AuthContext';
import { useLanguage } from './LanguageContext';
import { SupabaseService } from '@/lib/supabaseService';

interface FinanceContextType {
  transactions: Transaction[];
  categories: CategorySummary[];
  cards: PaymentCard[];
  pockets: Pocket[];
  selectedPocket: Pocket | null;
  setSelectedPocket: (pocket: Pocket | null) => void;
  debts: DebtItem[];
  assets: AssetItem[];
  budgets: CategoryBudget[];
  notes: NoteItem[];
  setNotes: React.Dispatch<React.SetStateAction<NoteItem[]>>;
  addNote: (note: Omit<NoteItem, 'id' | 'createdAt'>) => NoteItem;
  updateNote: (id: string, updates: Partial<Omit<NoteItem, 'id' | 'createdAt'>>) => NoteItem | null;
  deleteNote: (id: string) => boolean;
  wishlists: WishlistItem[];
  setWishlists: React.Dispatch<React.SetStateAction<WishlistItem[]>>;
  addWishlistItem: (item: Omit<WishlistItem, 'id' | 'createdAt'>) => WishlistItem;
  updateWishlistItem: (id: string, updates: Partial<Omit<WishlistItem, 'id' | 'createdAt'>>) => WishlistItem | null;
  deleteWishlistItem: (id: string) => boolean;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  goBackTab: () => boolean;
  tabHistory: NavTab[];
  activeModal: string | null;
  setActiveModal: (modal: string | null) => void;
  selectedTransaction: Transaction | null;
  setSelectedTransaction: (tx: Transaction | null) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  addTransaction: (tx: {
    title: string;
    category: Transaction['category'];
    amount: number;
    type: 'income' | 'expense';
    note?: string;
    pocketId?: string;
    date?: string;
  }) => Transaction;
  updateTransaction: (
    id: string,
    updates: Partial<Omit<Transaction, 'id'>>
  ) => Transaction | null;
  deleteTransaction: (id: string) => boolean;
  addCard: (card: Omit<PaymentCard, 'id'>) => PaymentCard;
  updateCard: (id: string, updates: Partial<Omit<PaymentCard, 'id'>>) => PaymentCard | null;
  deleteCard: (id: string) => boolean;
  setDefaultCard: (id: string) => void;
  addPocket: (pocket: Omit<Pocket, 'id' | 'createdAt'>) => Pocket;
  updatePocket: (id: string, updates: Partial<Omit<Pocket, 'id' | 'createdAt'>>) => Pocket | null;
  deletePocket: (id: string) => boolean;
  reorderPockets: (newPockets: Pocket[]) => void;
  transferBetweenPockets: (
    fromPocketId: string,
    toPocketId: string,
    amount: number,
    note?: string,
    date?: string
  ) => boolean;
  addDebt: (debt: Omit<DebtItem, 'id' | 'createdAt'>) => DebtItem;
  updateDebt: (id: string, updates: Partial<Omit<DebtItem, 'id' | 'createdAt'>>) => DebtItem | null;
  deleteDebt: (id: string, refundPayments?: boolean) => boolean;
  payDebtInstallment: (debtId: string, amount: number, pocketId?: string, debtTitle?: string) => boolean;
  addAsset: (asset: Omit<AssetItem, 'id' | 'createdAt'>) => AssetItem;
  updateAsset: (id: string, updates: Partial<Omit<AssetItem, 'id' | 'createdAt'>>) => AssetItem | null;
  deleteAsset: (id: string, refundToPocket?: boolean) => boolean;
  setCategoryBudget: (category: Transaction['category'], monthlyLimit: number) => CategoryBudget;
  deleteCategoryBudget: (category: Transaction['category']) => boolean;
  filteredTransactions: Transaction[];
  resetData: () => void;
  importTransactions: (payload: BatchImportRequest) => Promise<BatchImportResult>;
  balanceCardColor: string;
  setBalanceCardColor: (color: string) => void;
  syncWarning: string | null;
  dismissSyncWarning: () => void;
  retrySync: () => Promise<void>;
  availableMonths: string[];
  yearlyTotals: Record<string, YearlySummary>;
  isLoadingTransactions: boolean;
  isMonthLoaded: (yearMonth: string) => boolean;
  isYearLoaded: (year: string) => boolean;
  ensureMonthLoaded: (yearMonth: string) => Promise<void>;
  ensureYearLoaded: (year: string) => Promise<void>;
  ensureAllTransactionsLoaded: (searchQuery?: string) => Promise<void>;
}

const FinanceContext = createContext<FinanceContextType | undefined>(undefined);

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const { user, updateUser } = useAuth();
  const { language } = useLanguage();
  const [balanceCardColor, setBalanceCardColorState] = useState<string>(() => dataService.getBalanceCardColor());
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const syncWarningTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>(() => dataService.getTransactions());
  const [cards, setCards] = useState<PaymentCard[]>(() => dataService.getCards());
  const [pockets, setPockets] = useState<Pocket[]>(() => dataService.getPockets());
  const [selectedPocket, setSelectedPocket] = useState<Pocket | null>(null);
  const [debts, setDebts] = useState<DebtItem[]>(() => dataService.getDebts());
  const [assets, setAssets] = useState<AssetItem[]>(() => dataService.getAssets());
  const [budgets, setBudgets] = useState<CategoryBudget[]>(() => dataService.getBudgets());
  const [notes, setNotes] = useState<NoteItem[]>(() => dataService.getNotes());
  const [wishlists, setWishlists] = useState<WishlistItem[]>(() => dataService.getWishlists());
  const [categories, setCategories] = useState<CategorySummary[]>(CATEGORY_SUMMARIES);
  const [activeTab, setActiveTabState] = useState<NavTab>('home');
  const [tabHistory, setTabHistory] = useState<NavTab[]>(['home']);
  const [activeModal, setActiveModal] = useState<string | null>(null);
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [serverAvailableMonths, setServerAvailableMonths] = useState<string[]>([]);
  const [yearlyTotals, setYearlyTotals] = useState<Record<string, YearlySummary>>({});
  const [isLoadingTransactions, setIsLoadingTransactions] = useState<boolean>(false);

  // Tracks which months/years have been fetched into client state for remote accounts
  const loadedMonthsRef = useRef<Set<string>>(new Set());
  const loadedYearsRef = useRef<Set<string>>(new Set());
  const allTransactionsLoadedRef = useRef<boolean>(false);

  // Maps temporary local IDs (e.g. tx_..., pkt_...) to server UUIDs and awaits in-flight creations
  const idMapRef = useRef<Map<string, string>>(new Map());
  const pendingCreationRef = useRef<Map<string, Promise<string | null>>>(new Map());

  const resolveServerId = async (localOrServerId: string): Promise<string> => {
    const pending = pendingCreationRef.current.get(localOrServerId);
    if (pending) {
      try {
        const resolved = await pending;
        if (resolved) return resolved;
      } catch {
        // ignore
      }
    }
    return idMapRef.current.get(localOrServerId) || localOrServerId;
  };

  const replaceLocalIdInState = (localId: string, serverId: string, kind: 'tx' | 'pocket' | 'card' | 'debt' | 'asset' | 'note' | 'wish') => {
    idMapRef.current.set(localId, serverId);
    if (kind === 'tx') {
      const all = dataService.getTransactions().map((t) => (t.id === localId ? { ...t, id: serverId } : t));
      dataService.saveTransactions(all);
      setTransactions(all);
      setSelectedTransaction((prev) => (prev?.id === localId ? { ...prev, id: serverId } : prev));
    } else if (kind === 'pocket') {
      const allPkts = dataService.getPockets().map((p) => (p.id === localId ? { ...p, id: serverId } : p));
      dataService.savePockets(allPkts);
      setPockets(allPkts);
      setSelectedPocket((prev) => (prev?.id === localId ? { ...prev, id: serverId } : prev));
    } else if (kind === 'card') {
      const allCards = dataService.getCards().map((c) => (c.id === localId ? { ...c, id: serverId } : c));
      dataService.saveCards(allCards);
      setCards(allCards);
    } else if (kind === 'debt') {
      const allDebts = dataService.getDebts().map((d) => (d.id === localId ? { ...d, id: serverId } : d));
      dataService.saveDebts(allDebts);
      setDebts(allDebts);
    } else if (kind === 'asset') {
      const allAssets = dataService.getAssets().map((a) => (a.id === localId ? { ...a, id: serverId } : a));
      dataService.saveAssets(allAssets);
      setAssets(allAssets);
    } else if (kind === 'note') {
      const allNotes = dataService.getNotes().map((n) => (n.id === localId ? { ...n, id: serverId } : n));
      dataService.saveNotes(allNotes);
      setNotes(allNotes);
    } else if (kind === 'wish') {
      const allWishes = dataService.getWishlists().map((w) => (w.id === localId ? { ...w, id: serverId } : w));
      dataService.saveWishlists(allWishes);
      setWishlists(allWishes);
    }
  };

  const applyServerPockets = (serverPockets: Pocket[]) => {
    if (!serverPockets || serverPockets.length === 0) return;
    // Preserve local pocket ordering if present
    const localPockets = dataService.getPockets();
    const orderMap = new Map(localPockets.map((p, idx) => [p.id, p.order ?? idx]));
    const merged = [...serverPockets].sort(
      (a, b) => (orderMap.get(a.id) ?? 9999) - (orderMap.get(b.id) ?? 9999)
    );
    dataService.savePockets(merged);
    setPockets(merged);
    updateUser(dataService.getUser());
  };

  const setActiveTab = useCallback((tab: NavTab) => {
    setActiveTabState((prev) => {
      if (prev !== tab) {
        setTabHistory((h) => {
          if (h[h.length - 1] === tab) return h;
          return [...h, tab];
        });
      }
      return tab;
    });
  }, []);

  const goBackTab = useCallback((): boolean => {
    let handled = false;
    setTabHistory((h) => {
      if (h.length > 1) {
        const next = [...h];
        next.pop();
        const prevTab = next[next.length - 1] || 'home';
        setActiveTabState(prevTab);
        handled = true;
        return next;
      }
      return h;
    });

    if (!handled && activeTab !== 'home') {
      setActiveTabState('home');
      setTabHistory(['home']);
      return true;
    }
    return handled;
  }, [activeTab]);

  const setBalanceCardColor = useCallback((color: string) => {
    setBalanceCardColorState(color);
    dataService.saveBalanceCardColor(color);
  }, []);

  const isRemoteAccount = Boolean(user?.email && user.email !== 'smith@example.com');

  const dismissSyncWarning = useCallback(() => {
    if (syncWarningTimerRef.current) {
      clearTimeout(syncWarningTimerRef.current);
      syncWarningTimerRef.current = null;
    }
    setSyncWarning(null);
  }, []);

  const syncFromSupabase = useCallback(async () => {
    if (!user?.email || user.email === 'smith@example.com') return;
    try {
      const payload = await SupabaseService.syncAll();
      if (!payload) return;

      // Preserve browser-local pocket ordering across server refreshes
      const localPockets = dataService.getPockets();
      const localOrderMap = new Map(localPockets.map((p, idx) => [p.id, p.order ?? idx]));
      const activePockets = [...(payload.pockets || [])]
        .sort((a, b) => (localOrderMap.get(a.id) ?? 9999) - (localOrderMap.get(b.id) ?? 9999))
        .map((p, idx) => ({ ...p, order: localOrderMap.get(p.id) ?? idx }));
      setPockets(activePockets);

      const mappedTx = (payload.transactions || [])
        .map((t) => ({
          ...t,
          dateGroup: computeTxDateGroup(t.date),
        }))
        .sort((a, b) => {
          const timeA = a.timestamp || (a.date ? new Date(`${a.date} ${a.time || '00:00'}`).getTime() : 0);
          const timeB = b.timestamp || (b.date ? new Date(`${b.date} ${b.time || '00:00'}`).getTime() : 0);
          return timeB - timeA;
        });

      setTransactions(mappedTx);
      setCards(payload.cards || []);
      setDebts(payload.debts || []);
      setAssets(payload.assets || []);
      setBudgets(payload.budgets || []);
      setNotes(payload.notes || []);
      setWishlists(payload.wishlists || []);

      // Record initial 6-month sync window coverage and server aggregates
      const loadedSet = new Set<string>();
      if (payload.syncWindowStart && /^\d{4}-\d{2}-\d{2}$/.test(payload.syncWindowStart)) {
        const [sy, sm] = payload.syncWindowStart.split('-').map(Number);
        const nowD = new Date();
        const cursor = new Date(sy, sm - 1, 1);
        const endMonth = new Date(nowD.getFullYear(), nowD.getMonth(), 1);
        while (cursor <= endMonth) {
          loadedSet.add(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`);
          cursor.setMonth(cursor.getMonth() + 1);
        }
      }
      loadedMonthsRef.current = loadedSet;
      loadedYearsRef.current = new Set();
      allTransactionsLoadedRef.current = false;
      setServerAvailableMonths(payload.availableMonths || []);
      setYearlyTotals(payload.yearlyTotals || {});

      dataService.savePockets(activePockets);
      dataService.saveTransactions(mappedTx);
      dataService.saveCards(payload.cards || []);
      dataService.saveDebts(payload.debts || []);
      dataService.saveAssets(payload.assets || []);
      dataService.saveBudgets(payload.budgets || []);
      dataService.saveNotes(payload.notes || []);
      dataService.saveWishlists(payload.wishlists || []);

      const totalPocketsBalance = activePockets.reduce((sum, p) => sum + p.balance, 0);
      const liquidPocketsBalance = activePockets.filter((p) => !p.isAsset).reduce((sum, p) => sum + p.balance, 0);
      const curUser = dataService.getUser();
      curUser.balance = liquidPocketsBalance;
      curUser.totalBalance = totalPocketsBalance;
      dataService.saveUser(curUser);
      updateUser(curUser);
    } catch (err) {
      console.warn('Sync from server:', err);
    }
  }, [user?.email]);

  const handleSyncFailure = useCallback(
    async (actionLabel: string, err?: unknown) => {
      console.warn(`Supabase sync failed [${actionLabel}]:`, err);
      const msg =
        language === 'en'
          ? `Sync failed (${actionLabel}). Refreshing server state so your data stays consistent.`
          : `Gagal sinkron ke server (${actionLabel}). Data disinkronkan ulang agar tetap konsisten.`;
      setSyncWarning(msg);
      if (syncWarningTimerRef.current) clearTimeout(syncWarningTimerRef.current);
      syncWarningTimerRef.current = setTimeout(() => {
        setSyncWarning(null);
      }, 7000);
      await syncFromSupabase();
    },
    [language, syncFromSupabase]
  );

  const retrySync = useCallback(async () => {
    dismissSyncWarning();
    await syncFromSupabase();
  }, [dismissSyncWarning, syncFromSupabase]);

  const mergeTransactionsIntoState = useCallback((incoming: Transaction[]) => {
    if (!incoming || incoming.length === 0) return;
    const existing = dataService.getTransactions();
    const byId = new Map<string, Transaction>();
    for (const tx of existing) {
      byId.set(tx.id, tx);
    }
    for (const tx of incoming) {
      byId.set(tx.id, {
        ...tx,
        dateGroup: computeTxDateGroup(tx.date),
      });
    }
    const merged = Array.from(byId.values()).sort((a, b) => {
      const timeA = a.timestamp || (a.date ? new Date(`${a.date} ${a.time || '00:00'}`).getTime() : 0);
      const timeB = b.timestamp || (b.date ? new Date(`${b.date} ${b.time || '00:00'}`).getTime() : 0);
      return timeB - timeA;
    });
    dataService.saveTransactions(merged);
    setTransactions(merged);
  }, []);

  const isMonthLoaded = useCallback(
    (yearMonth: string): boolean => {
      if (!isRemoteAccount) return true;
      if (allTransactionsLoadedRef.current) return true;
      return loadedMonthsRef.current.has(yearMonth);
    },
    [isRemoteAccount]
  );

  const isYearLoaded = useCallback(
    (year: string): boolean => {
      if (!isRemoteAccount) return true;
      if (allTransactionsLoadedRef.current) return true;
      return loadedYearsRef.current.has(year);
    },
    [isRemoteAccount]
  );

  const ensureMonthLoaded = useCallback(
    async (yearMonth: string): Promise<void> => {
      if (!isRemoteAccount || !/^\d{4}-\d{2}$/.test(yearMonth)) return;
      if (allTransactionsLoadedRef.current || loadedMonthsRef.current.has(yearMonth)) return;

      setIsLoadingTransactions(true);
      try {
        const rows = await SupabaseService.fetchTransactionsByMonth(yearMonth);
        if (rows) {
          loadedMonthsRef.current.add(yearMonth);
          mergeTransactionsIntoState(rows);
        }
      } finally {
        setIsLoadingTransactions(false);
      }
    },
    [isRemoteAccount, mergeTransactionsIntoState]
  );

  const ensureYearLoaded = useCallback(
    async (year: string): Promise<void> => {
      if (!isRemoteAccount || !/^\d{4}$/.test(year)) return;
      if (allTransactionsLoadedRef.current || loadedYearsRef.current.has(year)) return;

      setIsLoadingTransactions(true);
      try {
        const rows = await SupabaseService.fetchTransactionsByYear(year);
        if (rows) {
          loadedYearsRef.current.add(year);
          for (let m = 1; m <= 12; m++) {
            loadedMonthsRef.current.add(`${year}-${String(m).padStart(2, '0')}`);
          }
          mergeTransactionsIntoState(rows);
        }
      } finally {
        setIsLoadingTransactions(false);
      }
    },
    [isRemoteAccount, mergeTransactionsIntoState]
  );

  const ensureAllTransactionsLoaded = useCallback(
    async (queryStr?: string): Promise<void> => {
      if (!isRemoteAccount) return;
      if (allTransactionsLoadedRef.current) return;

      setIsLoadingTransactions(true);
      try {
        const rows = await SupabaseService.fetchAllTransactions(queryStr);
        if (rows) {
          if (!queryStr?.trim()) {
            allTransactionsLoadedRef.current = true;
            for (const ym of serverAvailableMonths) {
              loadedMonthsRef.current.add(ym);
            }
          }
          mergeTransactionsIntoState(rows);
        }
      } finally {
        setIsLoadingTransactions(false);
      }
    },
    [isRemoteAccount, mergeTransactionsIntoState, serverAvailableMonths]
  );

  const availableMonths = useMemo(() => {
    const monthSet = new Set<string>();
    for (const ym of serverAvailableMonths) {
      // Only trust server snapshot for months not yet loaded into live state
      if (!loadedMonthsRef.current.has(ym)) {
        monthSet.add(ym);
      }
    }
    for (const tx of transactions) {
      if (tx.date && tx.date.length >= 7) {
        monthSet.add(tx.date.slice(0, 7));
      }
    }
    return Array.from(monthSet).sort().reverse();
  }, [serverAvailableMonths, transactions]);

  useEffect(() => {
    if (!user?.email) {
      setTransactions([]);
      setCards([]);
      setPockets([]);
      setDebts([]);
      setAssets([]);
      setBudgets([]);
      setNotes([]);
      setWishlists([]);
      return;
    }

    const isDemo = user.email === 'smith@example.com';
    const loadedTx = dataService.getTransactions();
    setTransactions(loadedTx !== null && loadedTx !== undefined ? loadedTx : isDemo ? INITIAL_TRANSACTIONS : []);

    const loadedCards = dataService.getCards();
    setCards(loadedCards !== null && loadedCards !== undefined ? loadedCards : isDemo ? INITIAL_CARDS : []);

    const loadedPockets = dataService.getPockets();
    setPockets(loadedPockets !== null && loadedPockets !== undefined ? loadedPockets : isDemo ? INITIAL_POCKETS : []);

    const loadedDebts = dataService.getDebts();
    setDebts(loadedDebts !== null && loadedDebts !== undefined ? loadedDebts : isDemo ? INITIAL_DEBTS : []);

    const loadedAssets = dataService.getAssets();
    setAssets(loadedAssets !== null && loadedAssets !== undefined ? loadedAssets : isDemo ? INITIAL_ASSETS : []);

    const loadedBudgets = dataService.getBudgets();
    setBudgets(loadedBudgets !== null && loadedBudgets !== undefined ? loadedBudgets : isDemo ? INITIAL_BUDGETS : []);

    const loadedNotes = dataService.getNotes();
    setNotes(loadedNotes !== null && loadedNotes !== undefined ? loadedNotes : isDemo ? INITIAL_NOTES : []);

    const loadedWishlists = dataService.getWishlists();
    setWishlists(loadedWishlists !== null && loadedWishlists !== undefined ? loadedWishlists : isDemo ? INITIAL_WISHLISTS : []);

    setBalanceCardColorState(dataService.getBalanceCardColor());

    if (!isDemo) {
      syncFromSupabase();
    }
  }, [user?.email, syncFromSupabase]);

  const addTransaction = (tx: {
    title: string;
    category: Transaction['category'];
    amount: number;
    type: 'income' | 'expense';
    note?: string;
    pocketId?: string;
    date?: string;
  }): Transaction => {
    const now = new Date();
    const todayStr = getLocalDateString(now);
    const txDate = tx.date && tx.date.trim() ? tx.date.trim() : todayStr;
    const timeStr = now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    const dateGroup = computeTxDateGroup(txDate);
    const txTimestamp = new Date(`${txDate}T${now.toTimeString().split(' ')[0]}`).getTime() || Date.now();
    const iconName = getCategoryIconName(tx.category, tx.type);

    const newTx = dataService.addTransaction({
      title: tx.title,
      category: tx.category,
      amount: tx.amount,
      type: tx.type,
      date: txDate,
      dateGroup,
      time: timeStr,
      timestamp: txTimestamp,
      note: tx.note || '',
      cardNumber: user.cardNumberMask,
      pocketId: tx.pocketId,
      iconName,
    });

    setTransactions(dataService.getTransactions());
    setPockets(dataService.getPockets());
    updateUser(dataService.getUser());

    if (isRemoteAccount) {
      const creationPromise = (async () => {
        const resolvedPocketId = newTx.pocketId ? await resolveServerId(newTx.pocketId) : undefined;
        const result = await SupabaseService.createTransaction({
          title: newTx.title,
          category: newTx.category,
          amount: newTx.amount,
          type: newTx.type,
          date: newTx.date,
          dateGroup: newTx.dateGroup,
          time: newTx.time,
          timestamp: newTx.timestamp,
          iconName: newTx.iconName,
          cardNumber: newTx.cardNumber,
          note: newTx.note,
          pocketId: resolvedPocketId,
          pocketName: newTx.pocketName,
        });
        if (result?.transaction) {
          replaceLocalIdInState(newTx.id, result.transaction.id, 'tx');
          if (result.pockets) applyServerPockets(result.pockets);
          return result.transaction.id;
        }
        await handleSyncFailure(language === 'en' ? 'add transaction' : 'tambah transaksi');
        return null;
      })().catch(async (err) => {
        await handleSyncFailure(language === 'en' ? 'add transaction' : 'tambah transaksi', err);
        return null;
      });

      pendingCreationRef.current.set(newTx.id, creationPromise);
      creationPromise.finally(() => pendingCreationRef.current.delete(newTx.id));
    }

    return newTx;
  };

  const updateTransaction = (
    id: string,
    updates: Partial<Omit<Transaction, 'id'>>
  ): Transaction | null => {
    const updated = dataService.updateTransaction(id, updates);
    if (!updated) return null;

    setTransactions(dataService.getTransactions());
    setPockets(dataService.getPockets());
    updateUser(dataService.getUser());

    if (isRemoteAccount) {
      (async () => {
        const serverId = await resolveServerId(id);
        const serverPocketId = updated.pocketId ? await resolveServerId(updated.pocketId) : undefined;
        const serverRecipientId =
          updated.category === 'transfer' && updated.recipient
            ? await resolveServerId(updated.recipient)
            : undefined;

        const res = await SupabaseService.updateTransaction(serverId, {
          ...updates,
          title: updated.title,
          category: updated.category,
          amount: updated.amount,
          type: updated.type,
          date: updated.date,
          dateGroup: updated.dateGroup,
          timestamp: updated.timestamp,
          iconName: updated.iconName,
          pocketId: serverPocketId,
          pocketName: updated.pocketName,
          recipient: serverRecipientId ?? null,
          note: updated.note,
        });
        if (!res) {
          await handleSyncFailure(language === 'en' ? 'update transaction' : 'ubah transaksi');
          return;
        }
        if (res.pockets) {
          applyServerPockets(res.pockets);
        }
      })().catch((err) =>
        handleSyncFailure(language === 'en' ? 'update transaction' : 'ubah transaksi', err)
      );
    }

    return updated;
  };

  const deleteTransaction = (id: string): boolean => {
    const ok = dataService.deleteTransaction(id);
    if (!ok) return false;

    setTransactions(dataService.getTransactions());
    setPockets(dataService.getPockets());
    updateUser(dataService.getUser());

    if (isRemoteAccount) {
      (async () => {
        const serverId = await resolveServerId(id);
        const res = await SupabaseService.deleteTransaction(serverId);
        if (!res) {
          await handleSyncFailure(language === 'en' ? 'delete transaction' : 'hapus transaksi');
          return;
        }
        if (res.pockets) {
          applyServerPockets(res.pockets);
        }
      })().catch((err) =>
        handleSyncFailure(language === 'en' ? 'delete transaction' : 'hapus transaksi', err)
      );
    }

    return ok;
  };

  const addCard = (cardData: Omit<PaymentCard, 'id'>): PaymentCard => {
    const newCard = dataService.addCard(cardData);
    setCards(dataService.getCards());
    updateUser(dataService.getUser());
    if (isRemoteAccount) {
      const p = SupabaseService.createCard(cardData)
        .then(async (sbCard) => {
          if (sbCard) {
            replaceLocalIdInState(newCard.id, sbCard.id, 'card');
            return sbCard.id;
          }
          await handleSyncFailure(language === 'en' ? 'add card' : 'tambah rekening');
          return null;
        })
        .catch(async (err) => {
          await handleSyncFailure(language === 'en' ? 'add card' : 'tambah rekening', err);
          return null;
        });
      pendingCreationRef.current.set(newCard.id, p);
      p.finally(() => pendingCreationRef.current.delete(newCard.id));
    }
    return newCard;
  };

  const updateCard = (id: string, updates: Partial<Omit<PaymentCard, 'id'>>): PaymentCard | null => {
    const updated = dataService.updateCard(id, updates);
    if (updated) {
      setCards(dataService.getCards());
      updateUser(dataService.getUser());
      if (isRemoteAccount) {
        resolveServerId(id)
          .then(async (sid) => {
            const ok = await SupabaseService.updateCard(sid, updates);
            if (!ok) await handleSyncFailure(language === 'en' ? 'update card' : 'ubah rekening');
          })
          .catch((err) => handleSyncFailure(language === 'en' ? 'update card' : 'ubah rekening', err));
      }
    }
    return updated;
  };

  const deleteCard = (id: string): boolean => {
    const ok = dataService.deleteCard(id);
    if (ok) {
      setCards(dataService.getCards());
      updateUser(dataService.getUser());
      if (isRemoteAccount) {
        resolveServerId(id)
          .then(async (sid) => {
            const res = await SupabaseService.deleteCard(sid);
            if (!res) await handleSyncFailure(language === 'en' ? 'delete card' : 'hapus rekening');
          })
          .catch((err) => handleSyncFailure(language === 'en' ? 'delete card' : 'hapus rekening', err));
      }
    }
    return ok;
  };

  const setDefaultCard = (id: string): void => {
    dataService.setDefaultCard(id);
    setCards(dataService.getCards());
    updateUser(dataService.getUser());
    if (isRemoteAccount) {
      resolveServerId(id)
        .then(async (sid) => {
          const ok = await SupabaseService.updateCard(sid, { isDefault: true });
          if (!ok) await handleSyncFailure(language === 'en' ? 'set default card' : 'ubah rekening utama');
        })
        .catch((err) => handleSyncFailure(language === 'en' ? 'set default card' : 'ubah rekening utama', err));
    }
  };

  const addPocket = (pocketData: Omit<Pocket, 'id' | 'createdAt'>): Pocket => {
    const created = dataService.addPocket(pocketData);
    const localTxs = dataService.getTransactions();
    const initialLocalTx =
      pocketData.balance > 0
        ? localTxs.find((t) => t.pocketId === created.id && t.title.startsWith('Setoran Awal:'))
        : undefined;

    setPockets(dataService.getPockets());
    setTransactions(localTxs);
    updateUser(dataService.getUser());

    if (isRemoteAccount) {
      const p = SupabaseService.createPocket(
        pocketData,
        initialLocalTx
          ? {
              title: initialLocalTx.title,
              category: initialLocalTx.category,
              amount: initialLocalTx.amount,
              type: initialLocalTx.type,
              date: initialLocalTx.date,
              dateGroup: initialLocalTx.dateGroup,
              time: initialLocalTx.time,
              timestamp: initialLocalTx.timestamp,
              iconName: initialLocalTx.iconName || 'ArrowDownLeft',
              note: initialLocalTx.note,
            }
          : undefined
      ).then(async (res) => {
        if (res?.pocket) {
          replaceLocalIdInState(created.id, res.pocket.id, 'pocket');
          if (initialLocalTx && res.transaction) {
            // Update local tx ID and pocketId cleanly
            const allTx = dataService.getTransactions().map((t) =>
              t.id === initialLocalTx.id
                ? { ...t, id: res.transaction!.id, pocketId: res.pocket.id }
                : t
            );
            dataService.saveTransactions(allTx);
            setTransactions(allTx);
            idMapRef.current.set(initialLocalTx.id, res.transaction.id);
          }
          return res.pocket.id;
        }
        await handleSyncFailure(language === 'en' ? 'create pocket' : 'buat kantong');
        return null;
      }).catch(async (err) => {
        await handleSyncFailure(language === 'en' ? 'create pocket' : 'buat kantong', err);
        return null;
      });
      pendingCreationRef.current.set(created.id, p);
      p.finally(() => pendingCreationRef.current.delete(created.id));
    }

    return created;
  };

  const updatePocket = (id: string, updates: Partial<Omit<Pocket, 'id' | 'createdAt'>>): Pocket | null => {
    const updated = dataService.updatePocket(id, updates);
    if (updated) {
      setPockets(dataService.getPockets());
      if (selectedPocket && selectedPocket.id === id) {
        setSelectedPocket(updated);
      }
      if (isRemoteAccount) {
        resolveServerId(id)
          .then(async (sid) => {
            const ok = await SupabaseService.updatePocket(sid, updates);
            if (!ok) await handleSyncFailure(language === 'en' ? 'update pocket' : 'ubah kantong');
          })
          .catch((err) => handleSyncFailure(language === 'en' ? 'update pocket' : 'ubah kantong', err));
      }
    }
    return updated;
  };

  const deletePocket = (id: string): boolean => {
    const target = pockets.find((p) => p.id === id);
    const ok = dataService.deletePocket(id);
    if (ok) {
      setPockets(dataService.getPockets());
      setTransactions(dataService.getTransactions());
      updateUser(dataService.getUser());
      if (selectedPocket && selectedPocket.id === id) {
        setSelectedPocket(null);
      }
      if (isRemoteAccount) {
        resolveServerId(id)
          .then(async (sid) => {
            const ok = await SupabaseService.deletePocket(sid, target?.name);
            if (!ok) await handleSyncFailure(language === 'en' ? 'delete pocket' : 'hapus kantong');
          })
          .catch((err) => handleSyncFailure(language === 'en' ? 'delete pocket' : 'hapus kantong', err));
      }
    }
    return ok;
  };

  const reorderPockets = useCallback((newPockets: Pocket[]): void => {
    const ordered = newPockets.map((p, idx) => ({ ...p, order: idx }));
    setPockets(ordered);
    dataService.savePockets(ordered);
  }, []);

  const transferBetweenPockets = (
    fromPocketId: string,
    toPocketId: string,
    amount: number,
    note?: string,
    date?: string
  ): boolean => {
    const tx = dataService.transferBetweenPockets(fromPocketId, toPocketId, amount, note, date);
    if (!tx) return false;

    const updatedPockets = dataService.getPockets();
    setPockets(updatedPockets);
    setTransactions(dataService.getTransactions());
    updateUser(dataService.getUser());
    const updatedSelected = updatedPockets.find((p) => p.id === fromPocketId) || null;
    setSelectedPocket(updatedSelected);

    if (isRemoteAccount) {
      const creationPromise = (async () => {
        const [srcId, dstId] = await Promise.all([
          resolveServerId(fromPocketId),
          resolveServerId(toPocketId),
        ]);
        const res = await SupabaseService.createTransaction({
          title: tx.title,
          category: tx.category,
          amount: tx.amount,
          type: tx.type,
          date: tx.date,
          dateGroup: tx.dateGroup,
          time: tx.time,
          timestamp: tx.timestamp,
          iconName: tx.iconName,
          note: tx.note,
          pocketId: srcId,
          pocketName: tx.pocketName,
          recipient: dstId,
        });
        if (res?.transaction) {
          replaceLocalIdInState(tx.id, res.transaction.id, 'tx');
          if (res.pockets) applyServerPockets(res.pockets);
          return res.transaction.id;
        }
        await handleSyncFailure(language === 'en' ? 'transfer funds' : 'pindah dana');
        return null;
      })().catch(async (err) => {
        await handleSyncFailure(language === 'en' ? 'transfer funds' : 'pindah dana', err);
        return null;
      });

      pendingCreationRef.current.set(tx.id, creationPromise);
      creationPromise.finally(() => pendingCreationRef.current.delete(tx.id));
    }

    return true;
  };

  const addDebt = (debt: Omit<DebtItem, 'id' | 'createdAt'>): DebtItem => {
    const created = dataService.addDebt(debt);
    setDebts(dataService.getDebts());
    if (isRemoteAccount) {
      const p = SupabaseService.createDebt(debt)
        .then(async (sbDebt) => {
          if (sbDebt) {
            replaceLocalIdInState(created.id, sbDebt.id, 'debt');
            return sbDebt.id;
          }
          await handleSyncFailure(language === 'en' ? 'add debt' : 'tambah hutang');
          return null;
        })
        .catch(async (err) => {
          await handleSyncFailure(language === 'en' ? 'add debt' : 'tambah hutang', err);
          return null;
        });
      pendingCreationRef.current.set(created.id, p);
      p.finally(() => pendingCreationRef.current.delete(created.id));
    }
    return created;
  };

  const updateDebt = (id: string, updates: Partial<Omit<DebtItem, 'id' | 'createdAt'>>): DebtItem | null => {
    const updated = dataService.updateDebt(id, updates);
    setDebts(dataService.getDebts());
    if (updated && isRemoteAccount) {
      resolveServerId(id)
        .then(async (sid) => {
          const ok = await SupabaseService.updateDebt(sid, updates);
          if (!ok) await handleSyncFailure(language === 'en' ? 'update debt' : 'ubah hutang');
        })
        .catch((err) => handleSyncFailure(language === 'en' ? 'update debt' : 'ubah hutang', err));
    }
    return updated;
  };

  const deleteDebt = (id: string, refundPayments = false): boolean => {
    const res = dataService.deleteDebt(id, refundPayments);
    if (res) {
      setDebts(dataService.getDebts());
      if (refundPayments) {
        setPockets(dataService.getPockets());
        setTransactions(dataService.getTransactions());
        updateUser(dataService.getUser());
      }
      if (isRemoteAccount) {
        resolveServerId(id)
          .then(async (sid) => {
            const srv = await SupabaseService.deleteDebt(sid, refundPayments);
            if (!srv?.ok) {
              await handleSyncFailure(language === 'en' ? 'delete debt' : 'hapus hutang');
              return;
            }
            if (srv.pockets) applyServerPockets(srv.pockets);
            if (srv.deletedTransactionIds && srv.deletedTransactionIds.length > 0) {
              const delSet = new Set(srv.deletedTransactionIds);
              const nextTxs = dataService.getTransactions().filter((t) => !delSet.has(t.id));
              dataService.saveTransactions(nextTxs);
              setTransactions(nextTxs);
            }
          })
          .catch((err) => handleSyncFailure(language === 'en' ? 'delete debt' : 'hapus hutang', err));
      }
    }
    return res;
  };

  const payDebtInstallment = (debtId: string, amount: number, pocketId?: string, debtTitle?: string): boolean => {
    const prevIds = new Set(dataService.getTransactions().map((t) => t.id));
    const success = dataService.payDebtInstallment(debtId, amount, pocketId, debtTitle);
    if (!success) return false;

    const updatedDebts = dataService.getDebts();
    const updatedPockets = dataService.getPockets();
    const updatedTxs = dataService.getTransactions();
    const createdTx = updatedTxs.find((t) => !prevIds.has(t.id));

    setDebts(updatedDebts);
    setPockets(updatedPockets);
    setTransactions(updatedTxs);
    updateUser(dataService.getUser());

    if (isRemoteAccount) {
      (async () => {
        const isManual = !pocketId || pocketId === 'none' || pocketId === 'manual';
        const [sidDebt, sidPocket] = await Promise.all([
          resolveServerId(debtId),
          isManual ? Promise.resolve(undefined) : resolveServerId(pocketId!),
        ]);

        const res = await SupabaseService.payDebtInstallment(
          sidDebt,
          amount,
          sidPocket,
          createdTx?.date,
          createdTx?.time,
          createdTx?.timestamp
        );
        if (!res) {
          await handleSyncFailure(language === 'en' ? 'pay installment' : 'bayar cicilan');
          return;
        }
        if (res.transaction && createdTx) {
          replaceLocalIdInState(createdTx.id, res.transaction.id, 'tx');
        }
        if (res.pockets) {
          applyServerPockets(res.pockets);
        }
      })().catch((err) =>
        handleSyncFailure(language === 'en' ? 'pay installment' : 'bayar cicilan', err)
      );
    }

    return true;
  };

  const addAsset = (asset: Omit<AssetItem, 'id' | 'createdAt'>): AssetItem => {
    const prevIds = new Set(dataService.getTransactions().map((t) => t.id));
    const created = dataService.addAsset(asset);
    setAssets(dataService.getAssets());

    const updatedTxs = dataService.getTransactions();
    const createdTx = updatedTxs.find((t) => !prevIds.has(t.id));

    if (asset.pocketId && asset.pocketId !== 'none') {
      setPockets(dataService.getPockets());
      setTransactions(updatedTxs);
      updateUser(dataService.getUser());
    }

    if (isRemoteAccount) {
      const pAsset = SupabaseService.createAsset(asset)
        .then(async (sbAsset) => {
          if (sbAsset) {
            replaceLocalIdInState(created.id, sbAsset.id, 'asset');
            return sbAsset.id;
          }
          await handleSyncFailure(language === 'en' ? 'add asset' : 'tambah aset');
          return null;
        })
        .catch(async (err) => {
          await handleSyncFailure(language === 'en' ? 'add asset' : 'tambah aset', err);
          return null;
        });
      pendingCreationRef.current.set(created.id, pAsset);
      pAsset.finally(() => pendingCreationRef.current.delete(created.id));

      if (asset.pocketId && asset.pocketId !== 'none' && createdTx) {
        const pTx = resolveServerId(asset.pocketId).then((sidPocket) =>
          SupabaseService.createTransaction({
            title: createdTx.title,
            category: createdTx.category,
            amount: createdTx.amount,
            type: createdTx.type,
            date: createdTx.date,
            dateGroup: createdTx.dateGroup,
            time: createdTx.time,
            timestamp: createdTx.timestamp,
            iconName: createdTx.iconName || 'Building2',
            note: createdTx.note,
            pocketId: sidPocket,
            pocketName: createdTx.pocketName,
          })
        ).then(async (res) => {
          if (res?.transaction) {
            replaceLocalIdInState(createdTx.id, res.transaction.id, 'tx');
            if (res.pockets) applyServerPockets(res.pockets);
            return res.transaction.id;
          }
          await handleSyncFailure(language === 'en' ? 'record asset purchase' : 'catat beli aset');
          return null;
        }).catch(async (err) => {
          await handleSyncFailure(language === 'en' ? 'record asset purchase' : 'catat beli aset', err);
          return null;
        });
        pendingCreationRef.current.set(createdTx.id, pTx);
        pTx.finally(() => pendingCreationRef.current.delete(createdTx.id));
      }
    }

    return created;
  };

  const updateAsset = (id: string, updates: Partial<Omit<AssetItem, 'id' | 'createdAt'>>): AssetItem | null => {
    const updated = dataService.updateAsset(id, updates);
    setAssets(dataService.getAssets());
    if (isRemoteAccount) {
      resolveServerId(id)
        .then(async (sid) => {
          const ok = await SupabaseService.updateAsset(sid, updates);
          if (!ok) await handleSyncFailure(language === 'en' ? 'update asset' : 'ubah aset');
        })
        .catch((err) => handleSyncFailure(language === 'en' ? 'update asset' : 'ubah aset', err));
    }
    return updated;
  };

  const deleteAsset = (id: string, refundToPocket = false): boolean => {
    const res = dataService.deleteAsset(id, refundToPocket);
    if (res) {
      setAssets(dataService.getAssets());
      if (refundToPocket) {
        setPockets(dataService.getPockets());
        setTransactions(dataService.getTransactions());
        updateUser(dataService.getUser());
      }
      if (isRemoteAccount) {
        resolveServerId(id)
          .then(async (sid) => {
            const srv = await SupabaseService.deleteAsset(sid, refundToPocket);
            if (!srv?.ok) {
              await handleSyncFailure(language === 'en' ? 'delete asset' : 'hapus aset');
              return;
            }
            if (srv.pockets) applyServerPockets(srv.pockets);
            if (srv.deletedTransactionIds && srv.deletedTransactionIds.length > 0) {
              const delSet = new Set(srv.deletedTransactionIds);
              const nextTxs = dataService.getTransactions().filter((t) => !delSet.has(t.id));
              dataService.saveTransactions(nextTxs);
              setTransactions(nextTxs);
            }
          })
          .catch((err) => handleSyncFailure(language === 'en' ? 'delete asset' : 'hapus aset', err));
      }
    }
    return res;
  };

  const setCategoryBudget = (category: Transaction['category'], monthlyLimit: number): CategoryBudget => {
    const res = dataService.setCategoryBudget(category, monthlyLimit);
    setBudgets(dataService.getBudgets());
    if (isRemoteAccount) {
      SupabaseService.saveBudget(category, monthlyLimit)
        .then(async (ok) => {
          if (!ok) await handleSyncFailure(language === 'en' ? 'save budget' : 'simpan anggaran');
        })
        .catch((err) => handleSyncFailure(language === 'en' ? 'save budget' : 'simpan anggaran', err));
    }
    return res;
  };

  const deleteCategoryBudget = (category: Transaction['category']): boolean => {
    const res = dataService.deleteCategoryBudget(category);
    if (res) {
      setBudgets(dataService.getBudgets());
      if (isRemoteAccount) {
        SupabaseService.deleteBudget(category)
          .then(async (ok) => {
            if (!ok) await handleSyncFailure(language === 'en' ? 'delete budget' : 'hapus anggaran');
          })
          .catch((err) => handleSyncFailure(language === 'en' ? 'delete budget' : 'hapus anggaran', err));
      }
    }
    return res;
  };

  const addNote = (note: Omit<NoteItem, 'id' | 'createdAt'>): NoteItem => {
    const newNote = dataService.addNote(note);
    setNotes(dataService.getNotes());
    if (isRemoteAccount) {
      const p = SupabaseService.createNote(note)
        .then(async (sbNote) => {
          if (sbNote) {
            replaceLocalIdInState(newNote.id, sbNote.id, 'note');
            return sbNote.id;
          }
          await handleSyncFailure(language === 'en' ? 'add note' : 'tambah catatan');
          return null;
        })
        .catch(async (err) => {
          await handleSyncFailure(language === 'en' ? 'add note' : 'tambah catatan', err);
          return null;
        });
      pendingCreationRef.current.set(newNote.id, p);
      p.finally(() => pendingCreationRef.current.delete(newNote.id));
    }
    return newNote;
  };

  const updateNote = (id: string, updates: Partial<Omit<NoteItem, 'id' | 'createdAt'>>): NoteItem | null => {
    const res = dataService.updateNote(id, updates);
    if (res) {
      setNotes(dataService.getNotes());
      if (isRemoteAccount) {
        resolveServerId(id)
          .then(async (sid) => {
            const ok = await SupabaseService.updateNote(sid, updates);
            if (!ok) await handleSyncFailure(language === 'en' ? 'update note' : 'ubah catatan');
          })
          .catch((err) => handleSyncFailure(language === 'en' ? 'update note' : 'ubah catatan', err));
      }
    }
    return res;
  };

  const deleteNote = (id: string): boolean => {
    const res = dataService.deleteNote(id);
    if (res) {
      setNotes(dataService.getNotes());
      if (isRemoteAccount) {
        resolveServerId(id)
          .then(async (sid) => {
            const ok = await SupabaseService.deleteNote(sid);
            if (!ok) await handleSyncFailure(language === 'en' ? 'delete note' : 'hapus catatan');
          })
          .catch((err) => handleSyncFailure(language === 'en' ? 'delete note' : 'hapus catatan', err));
      }
    }
    return res;
  };

  const addWishlistItem = (item: Omit<WishlistItem, 'id' | 'createdAt'>): WishlistItem => {
    const newItem = dataService.addWishlistItem(item);
    setWishlists((prev) => [newItem, ...prev.filter((w) => w.id !== newItem.id)]);
    if (isRemoteAccount) {
      const p = SupabaseService.createWishlist(item)
        .then(async (sbWish) => {
          if (sbWish) {
            replaceLocalIdInState(newItem.id, sbWish.id, 'wish');
            return sbWish.id;
          }
          await handleSyncFailure(language === 'en' ? 'add wishlist' : 'tambah impian');
          return null;
        })
        .catch(async (err) => {
          await handleSyncFailure(language === 'en' ? 'add wishlist' : 'tambah impian', err);
          return null;
        });
      pendingCreationRef.current.set(newItem.id, p);
      p.finally(() => pendingCreationRef.current.delete(newItem.id));
    }
    return newItem;
  };

  const updateWishlistItem = (id: string, updates: Partial<Omit<WishlistItem, 'id' | 'createdAt'>>): WishlistItem | null => {
    const res = dataService.updateWishlistItem(id, updates);
    setWishlists((prev) => prev.map((w) => (w.id === id ? { ...w, ...updates } : w)));
    if (isRemoteAccount) {
      resolveServerId(id)
        .then(async (sid) => {
          const ok = await SupabaseService.updateWishlist(sid, updates);
          if (!ok) await handleSyncFailure(language === 'en' ? 'update wishlist' : 'ubah impian');
        })
        .catch((err) => handleSyncFailure(language === 'en' ? 'update wishlist' : 'ubah impian', err));
    }
    return res;
  };

  const deleteWishlistItem = (id: string): boolean => {
    dataService.deleteWishlistItem(id);
    setWishlists((prev) => prev.filter((w) => w.id !== id));
    if (isRemoteAccount) {
      resolveServerId(id)
        .then(async (sid) => {
          const ok = await SupabaseService.deleteWishlist(sid);
          if (!ok) await handleSyncFailure(language === 'en' ? 'delete wishlist' : 'hapus impian');
        })
        .catch((err) => handleSyncFailure(language === 'en' ? 'delete wishlist' : 'hapus impian', err));
    }
    return true;
  };

  const resetData = () => {
    const isDemo = user?.email === 'smith@example.com';
    if (isDemo) {
      dataService.resetToDefaults();
      setTransactions(INITIAL_TRANSACTIONS);
      setCards(INITIAL_CARDS);
      setPockets(INITIAL_POCKETS);
      setDebts(INITIAL_DEBTS);
      setAssets(INITIAL_ASSETS);
      setBudgets(INITIAL_BUDGETS);
      setNotes(INITIAL_NOTES);
      setWishlists(INITIAL_WISHLISTS);
      setCategories(CATEGORY_SUMMARIES);
      setSelectedPocket(null);
      updateUser(dataService.getUser());
    } else {
      dataService.clearUserData(user.email);
      setTransactions([]);
      setCards([]);
      setPockets([]);
      setDebts([]);
      setAssets([]);
      setBudgets([]);
      setNotes([]);
      setWishlists([]);
      setCategories(CATEGORY_SUMMARIES);
      setSelectedPocket(null);
      setServerAvailableMonths([]);
      setYearlyTotals({});
      loadedMonthsRef.current = new Set();
      loadedYearsRef.current = new Set();
      allTransactionsLoadedRef.current = false;
      dataService.savePockets([]);
      dataService.saveTransactions([]);
      dataService.saveCards([]);
      dataService.saveDebts([]);
      dataService.saveAssets([]);
      dataService.saveBudgets([]);
      dataService.saveNotes([]);
      dataService.saveWishlists([]);
      updateUser({ balance: 0, totalBalance: 0 });
    }
    setBalanceCardColorState('default');
  };

  const importTransactions = async (payload: BatchImportRequest): Promise<BatchImportResult> => {
    if (!isRemoteAccount) {
      const res = dataService.importTransactionsBatch(payload);
      if (res.ok) {
        setPockets(dataService.getPockets());
        setTransactions(dataService.getTransactions());
        updateUser(dataService.getUser());
      }
      return res;
    }

    // Resolve any pending local pocket IDs to authoritative server UUIDs
    const resolveRef = async (ref?: string): Promise<string | undefined> => {
      if (!ref) return undefined;
      if (ref.startsWith('id:')) {
        const sid = await resolveServerId(ref.slice(3));
        return `id:${sid}`;
      }
      return ref;
    };

    const resolvedTxs = await Promise.all(
      payload.transactions.map(async (t) => ({
        ...t,
        pocketRef: await resolveRef(t.pocketRef),
        recipientRef: await resolveRef(t.recipientRef),
      }))
    );

    const serverRes = await SupabaseService.importData({
      ...payload,
      transactions: resolvedTxs,
    });

    if (!serverRes.ok) {
      return serverRes;
    }

    const activePockets = serverRes.pockets || [];
    const mappedTxs = (serverRes.transactions || [])
      .map((t) => ({
        ...t,
        dateGroup: computeTxDateGroup(t.date),
      }))
      .sort((a, b) => {
        const timeA = a.timestamp || (a.date ? new Date(`${a.date} ${a.time || '00:00'}`).getTime() : 0);
        const timeB = b.timestamp || (b.date ? new Date(`${b.date} ${b.time || '00:00'}`).getTime() : 0);
        return timeB - timeA;
      });

    setPockets(activePockets);
    setTransactions(mappedTxs);
    dataService.savePockets(activePockets);
    dataService.saveTransactions(mappedTxs);

    const totalPockets = activePockets.reduce((sum, p) => sum + p.balance, 0);
    const liquidPockets = activePockets.filter((p) => !p.isAsset).reduce((sum, p) => sum + p.balance, 0);
    const curUser = dataService.getUser();
    curUser.balance = liquidPockets;
    curUser.totalBalance = totalPockets;
    dataService.saveUser(curUser);
    updateUser(curUser);

    return serverRes;
  };

  const filteredTransactions = useMemo(() => {
    const query = searchQuery.trim();
    return transactions
      .filter((tx) => matchesTransactionSearch(tx, query, pockets))
      .sort((a, b) => {
        const timeA = a.timestamp || (a.date ? new Date(`${a.date} ${a.time || '00:00'}`).getTime() : 0);
        const timeB = b.timestamp || (b.date ? new Date(`${b.date} ${b.time || '00:00'}`).getTime() : 0);
        return timeB - timeA;
      });
  }, [transactions, searchQuery, pockets]);

  const contextValue = useMemo<FinanceContextType>(
    () => ({
      transactions,
      categories,
      cards,
      pockets,
      selectedPocket,
      setSelectedPocket,
      debts,
      assets,
      budgets,
      notes,
      setNotes,
      addNote,
      updateNote,
      deleteNote,
      wishlists,
      setWishlists,
      addWishlistItem,
      updateWishlistItem,
      deleteWishlistItem,
      activeTab,
      setActiveTab,
      goBackTab,
      tabHistory,
      activeModal,
      setActiveModal,
      selectedTransaction,
      setSelectedTransaction,
      searchQuery,
      setSearchQuery,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      addCard,
      updateCard,
      deleteCard,
      setDefaultCard,
      addPocket,
      updatePocket,
      deletePocket,
      reorderPockets,
      transferBetweenPockets,
      addDebt,
      updateDebt,
      deleteDebt,
      payDebtInstallment,
      addAsset,
      updateAsset,
      deleteAsset,
      setCategoryBudget,
      deleteCategoryBudget,
      filteredTransactions,
      resetData,
      importTransactions,
      balanceCardColor,
      setBalanceCardColor,
      syncWarning,
      dismissSyncWarning,
      retrySync,
      availableMonths,
      yearlyTotals,
      isLoadingTransactions,
      isMonthLoaded,
      isYearLoaded,
      ensureMonthLoaded,
      ensureYearLoaded,
      ensureAllTransactionsLoaded,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      user,
      transactions,
      categories,
      cards,
      pockets,
      selectedPocket,
      debts,
      assets,
      budgets,
      notes,
      wishlists,
      activeTab,
      tabHistory,
      activeModal,
      selectedTransaction,
      searchQuery,
      filteredTransactions,
      balanceCardColor,
      syncWarning,
      availableMonths,
      yearlyTotals,
      isLoadingTransactions,
    ]
  );

  return (
    <FinanceContext.Provider value={contextValue}>
      {children}
    </FinanceContext.Provider>
  );
}

export function useFinance() {
  const context = useContext(FinanceContext);
  if (!context) {
    throw new Error('useFinance must be used within a FinanceProvider');
  }
  return context;
}
