'use client';

import React, { useState, useRef, useMemo, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  ShoppingBag,
  Wifi,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRightLeft,
  Car,
  Building2,
  Utensils,
  Plus,
  X,
  CreditCard,
  Calendar,
  ChevronDown,
  Wallet,
  RotateCcw,
  Check,
  Loader2,
} from 'lucide-react';
import { useFinance } from '@/context/FinanceContext';
import { useLanguage } from '@/context/LanguageContext';
import {
  formatCurrency,
  formatTxDate,
  getTxPocketLabel,
  computeTxDateGroup,
  isInternalPocketTransfer,
  getLocalDateString,
} from '@/lib/utils';
import { Pocket, Transaction } from '@/types';

const renderTxIcon = (tx: Transaction) => {
  switch (tx.category) {
    case 'shopping':
      return <ShoppingBag className="w-5 h-5 text-slate-700 dark:text-white/90 stroke-[2]" />;
    case 'salary':
      return <ArrowDownLeft className="w-5 h-5 text-slate-700 dark:text-white/90 stroke-[2]" />;
    case 'bill':
      return <Wifi className="w-5 h-5 text-slate-700 dark:text-white/90 stroke-[2]" />;
    case 'travel':
      return <Car className="w-5 h-5 text-slate-700 dark:text-white/90 stroke-[2]" />;
    case 'investment':
      return <Building2 className="w-5 h-5 text-slate-700 dark:text-white/90 stroke-[2]" />;
    case 'food':
      return <Utensils className="w-5 h-5 text-slate-700 dark:text-white/90 stroke-[2]" />;
    case 'transfer':
      return <ArrowRightLeft className="w-5 h-5 text-slate-700 dark:text-white/90 stroke-[2]" />;
    default:
      if (
        tx.iconName === 'ArrowRightLeft' ||
        tx.title?.toLowerCase().includes('transfer') ||
        tx.title?.toLowerCase().includes('pindah')
      ) {
        return <ArrowRightLeft className="w-5 h-5 text-slate-700 dark:text-white/90 stroke-[2]" />;
      }
      if (tx.type === 'income') {
        return <ArrowDownLeft className="w-5 h-5 text-slate-700 dark:text-white/90 stroke-[2]" />;
      }
      if (tx.type === 'expense') {
        return <ArrowUpRight className="w-5 h-5 text-slate-700 dark:text-white/90 stroke-[2]" />;
      }
      return <CreditCard className="w-5 h-5 text-slate-700 dark:text-white/90 stroke-[2]" />;
  }
};

interface TxListRowProps {
  tx: Transaction;
  pockets: Pocket[];
  language: 'id' | 'en';
  onSelect: (tx: Transaction) => void;
}

const TxListRow: React.FC<TxListRowProps> = React.memo(({ tx, pockets, language, onSelect }) => {
  const isInternal = isInternalPocketTransfer(tx, pockets);
  const pocketLabel = getTxPocketLabel(tx, pockets);

  return (
    <div
      onClick={() => onSelect(tx)}
      className="flex items-center justify-between p-4 rounded-[22px] bg-white dark:bg-[#161B29] hover:bg-slate-50 dark:hover:bg-[#1A2031] transition-colors duration-150 cursor-pointer group shadow-sm active:scale-[0.99]"
      title="Click to view, edit, or delete"
    >
      <div className="flex items-center space-x-3.5 min-w-0 flex-1 mr-3">
        <div className="w-12 h-12 rounded-[18px] bg-slate-100 dark:bg-[#21283D] flex items-center justify-center flex-shrink-0 shadow-inner">
          {renderTxIcon(tx)}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white tracking-tight truncate">{tx.title}</h3>
          <p className="text-[11px] text-slate-500 dark:text-[#7B88A6] mt-0.5 font-medium flex items-center space-x-1.5 truncate">
            <span className="flex-shrink-0">{formatTxDate(tx.date, language)}</span>
            {pocketLabel && (
              <>
                <span className="flex-shrink-0">•</span>
                <span className="truncate">{pocketLabel}</span>
              </>
            )}
          </p>
        </div>
      </div>

      <div
        className={`text-sm font-bold tracking-tight ${
          isInternal
            ? 'text-slate-600 dark:text-slate-300'
            : tx.type === 'income'
            ? 'text-[#10B981]'
            : 'text-slate-900 dark:text-white'
        }`}
      >
        {isInternal
          ? formatCurrency(tx.amount)
          : tx.type === 'income'
          ? `+${formatCurrency(tx.amount)}`
          : `-${formatCurrency(tx.amount)}`}
      </div>
    </div>
  );
});
TxListRow.displayName = 'TxListRow';

type VirtualRowItem =
  | { kind: 'header'; id: string; title: string; isFirst: boolean }
  | { kind: 'tx'; id: string; tx: Transaction }
  | { kind: 'addButton'; id: string };

export const TransactionsView: React.FC = () => {
  const {
    filteredTransactions,
    pockets,
    setActiveTab,
    setActiveModal,
    setSelectedTransaction,
    searchQuery,
    setSearchQuery,
    availableMonths,
    isLoadingTransactions,
    ensureMonthLoaded,
    ensureAllTransactionsLoaded,
  } = useFinance();
  const { t, language } = useLanguage();

  const currentMonthStr = useMemo(() => getLocalDateString().slice(0, 7), []);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getLocalDateString().slice(0, 7));
  const [filterScope, setFilterScope] = useState<'selected_month' | 'week' | 'all_months'>('selected_month');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState<number>(() => new Date().getFullYear());

  const [showSearchInput, setShowSearchInput] = useState(false);
  const [filterType, setFilterType] = useState<'all' | 'income' | 'expense' | 'transfer'>('all');
  const [filterPocketId, setFilterPocketId] = useState<string>('all');
  const [openFilterMenu, setOpenFilterMenu] = useState<'period' | 'type' | 'pocket' | null>(null);
  const [localSearch, setLocalSearch] = useState(searchQuery);

  const listScrollRef = useRef<HTMLDivElement>(null);
  const filterBarRef = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openFilterMenu) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (filterBarRef.current && !filterBarRef.current.contains(e.target as Node)) {
        setOpenFilterMenu(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [openFilterMenu]);

  useEffect(() => {
    if (!pickerOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [pickerOpen]);

  // Fetch on-demand monthly/all transactions when switching to older periods
  useEffect(() => {
    if (filterScope === 'selected_month') {
      void ensureMonthLoaded(selectedMonth);
    } else if (filterScope === 'all_months') {
      void ensureAllTransactionsLoaded(searchQuery.trim() || undefined);
    }
  }, [filterScope, selectedMonth, searchQuery, ensureMonthLoaded, ensureAllTransactionsLoaded]);

  // Sync external clears -> local input
  useEffect(() => {
    setLocalSearch(searchQuery);
  }, [searchQuery]);

  // Debounce search query updates (200ms) so typing feels instant even with large datasets
  useEffect(() => {
    if (localSearch === searchQuery) return;
    const timer = setTimeout(() => {
      setSearchQuery(localSearch);
    }, 200);
    return () => clearTimeout(timer);
  }, [localSearch, searchQuery, setSearchQuery]);

  const maxNavigableMonth = useMemo(() => {
    const latestAvail = availableMonths[0];
    if (latestAvail && latestAvail > currentMonthStr) return latestAvail;
    return currentMonthStr;
  }, [availableMonths, currentMonthStr]);

  const availableMonthsSet = useMemo(() => new Set(availableMonths), [availableMonths]);

  const shiftMonth = (delta: number) => {
    const base = filterScope === 'all_months' ? currentMonthStr : selectedMonth;
    const [y, m] = base.split('-').map(Number);
    const nextDate = new Date(y, m - 1 + delta, 1);
    const nextYm = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}`;
    if (nextYm > maxNavigableMonth) return;
    setSelectedMonth(nextYm);
    setPickerYear(nextDate.getFullYear());
    setFilterScope('selected_month');
  };

  const formatMonthYearLabel = (ym: string, short = false) => {
    const [y, m] = ym.split('-').map(Number);
    if (!y || !m) return ym;
    const d = new Date(y, m - 1, 1);
    return d.toLocaleDateString(language === 'id' ? 'id-ID' : 'en-US', {
      month: short ? 'short' : 'long',
      year: 'numeric',
    });
  };

  const finalFiltered = useMemo(() => {
    const nowMs = Date.now();
    const oneDay = 24 * 60 * 60 * 1000;

    return filteredTransactions
      .filter((tx) => {
        if (filterScope === 'selected_month') {
          if (!tx.date || !tx.date.startsWith(selectedMonth)) return false;
        } else if (filterScope === 'week') {
          const txTime = tx.timestamp || (tx.date ? new Date(tx.date).getTime() : nowMs);
          const diffMs = nowMs - txTime;
          const isWithin7Days = diffMs <= 7 * oneDay;
          const dynamicGroup = computeTxDateGroup(tx.date);
          const isGroupWeek = ['TODAY', 'YESTERDAY', 'EARLIER THIS WEEK'].includes(dynamicGroup);
          if (!isWithin7Days && !isGroupWeek) return false;
        }

        if (filterType !== 'all') {
          const isTransfer = isInternalPocketTransfer(tx, pockets);
          if (filterType === 'income' && (tx.type !== 'income' || isTransfer)) return false;
          if (filterType === 'expense' && (tx.type !== 'expense' || isTransfer)) return false;
          if (filterType === 'transfer' && !isTransfer) return false;
        }

        if (filterPocketId !== 'all') {
          const targetPocket = pockets.find((p) => p.id === filterPocketId);
          const isTransfer = isInternalPocketTransfer(tx, pockets);
          const matchesSource =
            tx.pocketId === filterPocketId ||
            Boolean(targetPocket && tx.pocketName?.toLowerCase() === targetPocket.name.toLowerCase());
          const matchesDest =
            isTransfer &&
            (tx.recipient === filterPocketId ||
              Boolean(targetPocket && tx.recipient?.toLowerCase() === targetPocket.name.toLowerCase()));
          if (!matchesSource && !matchesDest) return false;
        }

        return true;
      })
      .sort((a, b) => {
        const timeA = a.timestamp || (a.date ? new Date(`${a.date} ${a.time || '00:00'}`).getTime() : 0);
        const timeB = b.timestamp || (b.date ? new Date(`${b.date} ${b.time || '00:00'}`).getTime() : 0);
        return timeB - timeA;
      });
  }, [filteredTransactions, filterScope, selectedMonth, filterType, filterPocketId, pockets]);

  const periodSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of finalFiltered) {
      if (isInternalPocketTransfer(tx, pockets)) continue;
      if (tx.type === 'income') income += tx.amount;
      else if (tx.type === 'expense') expense += tx.amount;
    }
    return { income, expense };
  }, [finalFiltered, pockets]);

  const virtualItems = useMemo<VirtualRowItem[]>(() => {
    if (finalFiltered.length === 0) return [];

    const now = new Date();
    const todayStr = getLocalDateString(now);
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yesterdayStr = getLocalDateString(yesterday);

    const rows: VirtualRowItem[] = [];
    let currentDateKey = '';
    let isFirstGroup = true;

    for (const tx of finalFiltered) {
      const dateKey = tx.date || 'unknown';
      if (dateKey !== currentDateKey) {
        currentDateKey = dateKey;
        const formattedDate = formatTxDate(dateKey, language);
        let displayTitle = formattedDate || dateKey;
        if (dateKey === todayStr) {
          displayTitle = `${t('today')} • ${formattedDate}`;
        } else if (dateKey === yesterdayStr) {
          displayTitle = `${t('yesterday')} • ${formattedDate}`;
        }
        rows.push({
          kind: 'header',
          id: `hdr_${dateKey}`,
          title: displayTitle,
          isFirst: isFirstGroup,
        });
        isFirstGroup = false;
      }
      rows.push({ kind: 'tx', id: `tx_${tx.id}`, tx });
    }

    rows.push({ kind: 'addButton', id: 'add_tx_footer' });
    return rows;
  }, [finalFiltered, language, t]);

  const rowVirtualizer = useVirtualizer({
    count: virtualItems.length,
    getScrollElement: () => listScrollRef.current,
    useFlushSync: false,
    estimateSize: (index) => {
      const item = virtualItems[index];
      if (!item) return 86;
      if (item.kind === 'header') return item.isFirst ? 28 : 42;
      if (item.kind === 'addButton') return 78;
      return 88;
    },
    overscan: 6,
  });

  const hasActiveFilters =
    filterScope !== 'selected_month' ||
    filterType !== 'all' ||
    filterPocketId !== 'all' ||
    localSearch.trim().length > 0;

  const handleResetFilters = () => {
    setSelectedMonth(currentMonthStr);
    setPickerYear(Number(currentMonthStr.slice(0, 4)));
    setFilterScope('selected_month');
    setFilterType('all');
    setFilterPocketId('all');
    setOpenFilterMenu(null);
    setLocalSearch('');
    setSearchQuery('');
  };

  return (
    <div className="flex flex-col h-full text-slate-900 dark:text-white w-full min-h-0 space-y-3">
      {/* 1. Top Header (Fixed) */}
      <div className="flex items-center justify-between pt-1 flex-shrink-0">
        <button
          onClick={() => setActiveTab('home')}
          className="w-10 h-10 rounded-full bg-white dark:bg-[#181E2E] flex items-center justify-center text-slate-700 dark:text-white/90 hover:bg-slate-50 dark:hover:bg-[#20283E] active:scale-95 transition-all shadow-sm cursor-pointer"
          aria-label="Back"
        >
          <ChevronLeft className="w-5 h-5 stroke-[2.2]" />
        </button>

        <h1 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">{t('tx_title')}</h1>

        <button
          onClick={() => {
            setShowSearchInput((prev) => !prev);
            setOpenFilterMenu(null);
            setPickerOpen(false);
          }}
          className={`w-10 h-10 rounded-full flex items-center justify-center transition-all shadow-sm cursor-pointer relative ${
            showSearchInput || hasActiveFilters
              ? 'bg-[#635BFF] text-white'
              : 'bg-white dark:bg-[#181E2E] text-slate-700 dark:text-white/90 hover:bg-slate-50 dark:hover:bg-[#20283E] active:scale-95'
          }`}
          aria-label="Search & Filter"
        >
          <Search className="w-4 h-4 stroke-[2.2]" />
          {hasActiveFilters && !showSearchInput && (
            <span className="w-2 h-2 rounded-full bg-emerald-400 absolute top-2 right-2 ring-2 ring-white dark:ring-[#0A0D15]" />
          )}
        </button>
      </div>

      {/* Month & Year Navigator + Mini Summary Strip */}
      <div
        ref={pickerRef}
        className={`flex-shrink-0 rounded-[20px] bg-white dark:bg-[#141824] px-3 py-2.5 shadow-sm border border-slate-100/80 dark:border-[#1E2538] relative space-y-2 ${
          pickerOpen ? 'z-40' : 'z-20'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label={language === 'id' ? 'Bulan Sebelumnya' : 'Previous Month'}
            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#1C2233] hover:bg-slate-200 dark:hover:bg-[#252E44] flex items-center justify-center text-slate-700 dark:text-slate-200 active:scale-95 transition-all cursor-pointer flex-shrink-0"
          >
            <ChevronLeft className="w-4 h-4 stroke-[2.2]" />
          </button>

          <button
            type="button"
            onClick={() => {
              setPickerYear(Number(selectedMonth.slice(0, 4)) || new Date().getFullYear());
              setPickerOpen((prev) => !prev);
              setOpenFilterMenu(null);
            }}
            className="flex-1 min-w-0 py-1 px-2.5 rounded-xl hover:bg-slate-100/80 dark:hover:bg-[#1C2233]/80 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5 text-[#635BFF] flex-shrink-0" />
            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
              {filterScope === 'all_months'
                ? language === 'id'
                  ? 'Semua Bulan'
                  : 'All Months'
                : filterScope === 'week'
                  ? t('filter_week')
                  : formatMonthYearLabel(selectedMonth)}
            </span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-[#1C2233] text-slate-500 dark:text-[#7B88A6] flex-shrink-0">
              {finalFiltered.length}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 flex-shrink-0 transition-transform ${
                pickerOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <button
            type="button"
            onClick={() => shiftMonth(1)}
            disabled={filterScope === 'selected_month' && selectedMonth >= maxNavigableMonth}
            aria-label={language === 'id' ? 'Bulan Berikutnya' : 'Next Month'}
            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#1C2233] hover:bg-slate-200 dark:hover:bg-[#252E44] disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center text-slate-700 dark:text-slate-200 active:scale-95 transition-all cursor-pointer flex-shrink-0"
          >
            <ChevronRight className="w-4 h-4 stroke-[2.2]" />
          </button>
        </div>

        {/* Mini Period Summary Strip */}
        <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-[#1E2538] text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-slate-400 dark:text-[#7B88A6] font-medium">
              {language === 'id' ? 'Masuk:' : 'In:'}
            </span>
            <span className="font-bold text-emerald-600 dark:text-[#10B981] truncate">
              +{formatCurrency(periodSummary.income)}
            </span>
          </div>
          {isLoadingTransactions && (
            <Loader2 className="w-3.5 h-3.5 text-[#635BFF] animate-spin flex-shrink-0" />
          )}
          <div className="flex items-center gap-1.5 min-w-0 justify-end">
            <span className="text-slate-400 dark:text-[#7B88A6] font-medium">
              {language === 'id' ? 'Keluar:' : 'Out:'}
            </span>
            <span className="font-bold text-rose-500 dark:text-[#F43F5E] truncate">
              -{formatCurrency(periodSummary.expense)}
            </span>
          </div>
        </div>

        {/* Month & Year Picker Popover */}
        <AnimatePresence>
          {pickerOpen && (
            <motion.div
              initial={{ opacity: 0, y: -4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.98 }}
              transition={{ duration: 0.15 }}
              className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-2xl bg-white dark:bg-[#141824] border border-slate-200/90 dark:border-[#273047] shadow-2xl p-3 space-y-3"
            >
              {/* Year Switcher */}
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setPickerYear((y) => y - 1)}
                  className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-[#1C2233] hover:bg-slate-200 dark:hover:bg-[#252E44] flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-extrabold text-slate-900 dark:text-white tracking-wide">
                  {pickerYear}
                </span>
                <button
                  type="button"
                  onClick={() => setPickerYear((y) => y + 1)}
                  disabled={pickerYear >= Number(maxNavigableMonth.slice(0, 4))}
                  className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-[#1C2233] hover:bg-slate-200 dark:hover:bg-[#252E44] disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* 3x4 Month Grid */}
              <div className="grid grid-cols-4 gap-1.5">
                {Array.from({ length: 12 }, (_, idx) => {
                  const mm = String(idx + 1).padStart(2, '0');
                  const ym = `${pickerYear}-${mm}`;
                  const label = new Date(pickerYear, idx, 1).toLocaleDateString(
                    language === 'id' ? 'id-ID' : 'en-US',
                    { month: 'short' }
                  );
                  const hasData = availableMonthsSet.has(ym);
                  const isFuture = ym > maxNavigableMonth && !hasData;
                  const isActive = filterScope === 'selected_month' && selectedMonth === ym;

                  return (
                    <button
                      key={ym}
                      type="button"
                      disabled={isFuture}
                      onClick={() => {
                        setSelectedMonth(ym);
                        setFilterScope('selected_month');
                        setPickerOpen(false);
                      }}
                      className={`relative py-2 px-1 rounded-xl text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                        isActive
                          ? 'bg-[#635BFF] text-white shadow-sm'
                          : 'bg-slate-100/80 dark:bg-[#1C2233] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#252E44]'
                      }`}
                    >
                      <span>{label}</span>
                      {hasData && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full absolute bottom-1 left-1/2 -translate-x-1/2 ${
                            isActive ? 'bg-white' : 'bg-[#635BFF] dark:bg-[#8C86FF]'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Quick Scope Buttons */}
              <div className="flex items-center gap-2 pt-1 border-t border-slate-100 dark:border-[#1E2538]">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMonth(currentMonthStr);
                    setPickerYear(Number(currentMonthStr.slice(0, 4)));
                    setFilterScope('selected_month');
                    setPickerOpen(false);
                  }}
                  className="flex-1 py-1.5 rounded-xl bg-slate-100 dark:bg-[#1C2233] hover:bg-slate-200 dark:hover:bg-[#252E44] text-[11px] font-bold text-[#635BFF] dark:text-[#8C86FF] cursor-pointer transition-colors"
                >
                  {language === 'id' ? 'Bulan Ini' : 'This Month'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFilterScope('all_months');
                    setPickerOpen(false);
                  }}
                  className={`flex-1 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer transition-colors ${
                    filterScope === 'all_months'
                      ? 'bg-[#635BFF] text-white'
                      : 'bg-slate-100 dark:bg-[#1C2233] hover:bg-slate-200 dark:hover:bg-[#252E44] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {language === 'id' ? 'Semua Bulan' : 'All Months'}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Compact 2-Row Search & Filter Strip (Fixed) */}
      <AnimatePresence>
        {showSearchInput && (
          <motion.div
            ref={filterBarRef}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="flex-shrink-0 relative z-30"
          >
            <div className="p-2.5 rounded-[20px] bg-white dark:bg-[#141824] flex flex-col space-y-2 shadow-md border border-slate-100/80 dark:border-[#1E2538]">
              {/* Row 1: Search Input + Optional Reset Button */}
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <input
                    type="text"
                    value={localSearch}
                    onChange={(e) => setLocalSearch(e.target.value)}
                    placeholder={
                      language === 'id'
                        ? 'Cari judul, nominal, kantong, kategori...'
                        : 'Search title, amount, pocket, category...'
                    }
                    className="w-full bg-slate-50 dark:bg-[#1C2233] border border-slate-200 dark:border-[#273047] text-slate-900 dark:text-white text-xs rounded-xl py-2 pl-9 pr-8 focus:outline-none focus:border-[#635BFF] transition-all placeholder:text-slate-400 dark:placeholder:text-[#64728E]"
                    autoFocus
                  />
                  <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#64728E] absolute left-3 top-1/2 -translate-y-1/2" />
                  {localSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setLocalSearch('');
                        setSearchQuery('');
                      }}
                      aria-label={language === 'id' ? 'Hapus pencarian' : 'Clear search'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#64728E] hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    title={language === 'id' ? 'Reset Filter' : 'Reset Filters'}
                    className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-[#1C2233] hover:bg-slate-200 dark:hover:bg-[#252E44] text-[11px] font-semibold text-[#635BFF] dark:text-[#8C86FF] flex items-center gap-1 flex-shrink-0 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              {/* Row 2: Single-Line Compact Filter Pills */}
              {(() => {
                const scopeOptions = [
                  {
                    id: 'selected_month' as const,
                    label:
                      selectedMonth === currentMonthStr
                        ? language === 'id'
                          ? 'Bulan Ini'
                          : 'This Month'
                        : formatMonthYearLabel(selectedMonth, true),
                    shortLabel:
                      selectedMonth === currentMonthStr
                        ? language === 'id'
                          ? 'Bulan Ini'
                          : 'This Month'
                        : formatMonthYearLabel(selectedMonth, true),
                  },
                  { id: 'week' as const, label: t('filter_week'), shortLabel: t('filter_week') },
                  {
                    id: 'all_months' as const,
                    label: language === 'id' ? 'Semua Bulan' : 'All Months',
                    shortLabel: language === 'id' ? 'Semua' : 'All',
                  },
                ];
                const typeOptions = [
                  { id: 'all' as const, label: language === 'id' ? 'Semua Tipe' : 'All Types', shortLabel: language === 'id' ? 'Tipe' : 'Type' },
                  { id: 'income' as const, label: language === 'id' ? '+ Pemasukan' : '+ Income', shortLabel: language === 'id' ? '+ Masuk' : '+ Income' },
                  { id: 'expense' as const, label: language === 'id' ? '- Pengeluaran' : '- Expense', shortLabel: language === 'id' ? '- Keluar' : '- Expense' },
                  { id: 'transfer' as const, label: '⇄ Transfer', shortLabel: '⇄ Transfer' },
                ];
                const activeScopeOpt = scopeOptions.find((o) => o.id === filterScope) || scopeOptions[0];
                const activeTypeOpt = typeOptions.find((o) => o.id === filterType) || typeOptions[0];
                const activePocketObj = pockets.find((p) => p.id === filterPocketId);

                return (
                  <div className="relative">
                    <div className="grid grid-cols-3 gap-1.5">
                      {/* Pill 1: Scope */}
                      <button
                        type="button"
                        onClick={() => setOpenFilterMenu((prev) => (prev === 'period' ? null : 'period'))}
                        className={`py-1.5 px-2.5 rounded-xl text-[11px] font-semibold flex items-center justify-between gap-1 min-w-0 cursor-pointer transition-all ${
                          filterScope !== 'selected_month'
                            ? 'bg-[#635BFF] text-white shadow-xs'
                            : 'bg-slate-100 dark:bg-[#1C2233] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#242C42]'
                        }`}
                      >
                        <span className="flex items-center gap-1 min-w-0">
                          <Calendar className="w-3 h-3 flex-shrink-0" />
                          <span className="truncate">{activeScopeOpt.shortLabel}</span>
                        </span>
                        <ChevronDown className={`w-3 h-3 flex-shrink-0 transition-transform ${openFilterMenu === 'period' ? 'rotate-180' : ''}`} />
                      </button>

                      {/* Pill 2: Type */}
                      <button
                        type="button"
                        onClick={() => setOpenFilterMenu((prev) => (prev === 'type' ? null : 'type'))}
                        className={`py-1.5 px-2.5 rounded-xl text-[11px] font-semibold flex items-center justify-between gap-1 min-w-0 cursor-pointer transition-all ${
                          filterType === 'income'
                            ? 'bg-[#10B981] text-white shadow-xs'
                            : filterType === 'expense'
                              ? 'bg-[#F43F5E] text-white shadow-xs'
                              : filterType === 'transfer'
                                ? 'bg-indigo-600 text-white shadow-xs'
                                : 'bg-slate-100 dark:bg-[#1C2233] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#242C42]'
                        }`}
                      >
                        <span className="truncate">{activeTypeOpt.shortLabel}</span>
                        <ChevronDown className={`w-3 h-3 flex-shrink-0 transition-transform ${openFilterMenu === 'type' ? 'rotate-180' : ''}`} />
                      </button>

                      {/* Pill 3: Pocket */}
                      <button
                        type="button"
                        onClick={() => setOpenFilterMenu((prev) => (prev === 'pocket' ? null : 'pocket'))}
                        className={`py-1.5 px-2.5 rounded-xl text-[11px] font-semibold flex items-center justify-between gap-1 min-w-0 cursor-pointer transition-all ${
                          filterPocketId !== 'all'
                            ? 'bg-[#635BFF] text-white shadow-xs'
                            : 'bg-slate-100 dark:bg-[#1C2233] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#242C42]'
                        }`}
                      >
                        <span className="flex items-center gap-1 min-w-0">
                          <Wallet className="w-3 h-3 flex-shrink-0" />
                          <span className="truncate">
                            {activePocketObj ? activePocketObj.name : (language === 'id' ? 'Kantong' : 'Pocket')}
                          </span>
                        </span>
                        <ChevronDown className={`w-3 h-3 flex-shrink-0 transition-transform ${openFilterMenu === 'pocket' ? 'rotate-180' : ''}`} />
                      </button>
                    </div>

                    {/* Floating Dropdown Menu for Selected Pill */}
                    <AnimatePresence>
                      {openFilterMenu && (
                        <motion.div
                          initial={{ opacity: 0, y: -4, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -4, scale: 0.98 }}
                          transition={{ duration: 0.14 }}
                          className="absolute left-0 right-0 top-full mt-1.5 z-40 rounded-2xl bg-white dark:bg-[#141824] border border-slate-200/90 dark:border-[#273047] shadow-xl p-1.5 max-h-56 overflow-y-auto"
                        >
                          {openFilterMenu === 'period' &&
                            scopeOptions.map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setFilterScope(opt.id);
                                  setOpenFilterMenu(null);
                                }}
                                className={`w-full px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-between cursor-pointer transition-colors ${
                                  filterScope === opt.id
                                    ? 'bg-[#635BFF]/10 text-[#635BFF] dark:text-[#8C86FF] font-semibold'
                                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1C2233]'
                                }`}
                              >
                                <span>{opt.label}</span>
                                {filterScope === opt.id && <Check className="w-3.5 h-3.5" />}
                              </button>
                            ))}

                          {openFilterMenu === 'type' &&
                            typeOptions.map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setFilterType(opt.id);
                                  setOpenFilterMenu(null);
                                }}
                                className={`w-full px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-between cursor-pointer transition-colors ${
                                  filterType === opt.id
                                    ? 'bg-[#635BFF]/10 text-[#635BFF] dark:text-[#8C86FF] font-semibold'
                                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1C2233]'
                                }`}
                              >
                                <span>{opt.label}</span>
                                {filterType === opt.id && <Check className="w-3.5 h-3.5" />}
                              </button>
                            ))}

                          {openFilterMenu === 'pocket' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setFilterPocketId('all');
                                  setOpenFilterMenu(null);
                                }}
                                className={`w-full px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-between cursor-pointer transition-colors ${
                                  filterPocketId === 'all'
                                    ? 'bg-[#635BFF]/10 text-[#635BFF] dark:text-[#8C86FF] font-semibold'
                                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1C2233]'
                                }`}
                              >
                                <span>{language === 'id' ? 'Semua Kantong' : 'All Pockets'}</span>
                                {filterPocketId === 'all' && <Check className="w-3.5 h-3.5" />}
                              </button>
                              {pockets.map((pkt) => (
                                <button
                                  key={pkt.id}
                                  type="button"
                                  onClick={() => {
                                    setFilterPocketId(pkt.id);
                                    setOpenFilterMenu(null);
                                  }}
                                  className={`w-full px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-between cursor-pointer transition-colors ${
                                    filterPocketId === pkt.id
                                      ? 'bg-[#635BFF]/10 text-[#635BFF] dark:text-[#8C86FF] font-semibold'
                                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1C2233]'
                                  }`}
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <span
                                      className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                                      style={{ backgroundColor: pkt.color || '#635BFF' }}
                                    />
                                    <span className="truncate">{pkt.name}</span>
                                  </span>
                                  {filterPocketId === pkt.id && <Check className="w-3.5 h-3.5 flex-shrink-0" />}
                                </button>
                              ))}
                            </>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })()}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2. Virtualized Grouped Transaction List (Renders only visible items) */}
      <div
        ref={listScrollRef}
        className="flex-1 overflow-y-auto scrollbar-none min-h-0 pt-1 -mx-2"
      >
        {virtualItems.length === 0 ? (
          <div className="text-center py-12 px-2 text-slate-400 dark:text-[#64728E] text-xs flex flex-col items-center space-y-3">
            {isLoadingTransactions ? (
              <>
                <Loader2 className="w-6 h-6 text-[#635BFF] animate-spin" />
                <p>{language === 'id' ? 'Memuat transaksi...' : 'Loading transactions...'}</p>
              </>
            ) : (
              <>
                <p>
                  {filterScope === 'selected_month' && !localSearch.trim()
                    ? language === 'id'
                      ? `Belum ada transaksi di ${formatMonthYearLabel(selectedMonth)}.`
                      : `No transactions in ${formatMonthYearLabel(selectedMonth)}.`
                    : t('no_tx_found')}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {filterScope !== 'all_months' && localSearch.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => setFilterScope('all_months')}
                      className="text-xs px-3 py-1.5 rounded-xl bg-[#635BFF]/10 text-[#635BFF] dark:text-[#8C86FF] font-semibold cursor-pointer"
                    >
                      {language === 'id' ? 'Cari di Semua Bulan' : 'Search All Months'}
                    </button>
                  )}
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="text-xs text-[#635BFF] hover:text-[#827CFF] font-semibold underline cursor-pointer"
                    >
                      {language === 'id' ? 'Reset Filter' : 'Reset Filters'}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          <div
            style={{
              height: `${rowVirtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {rowVirtualizer.getVirtualItems().map((virtualRow) => {
              const item = virtualItems[virtualRow.index];
              if (!item) return null;

              return (
                <div
                  key={item.id}
                  data-index={virtualRow.index}
                  ref={rowVirtualizer.measureElement}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                  className="px-2"
                >
                  {item.kind === 'header' && (
                    <div className={item.isFirst ? 'pb-2' : 'pt-3 pb-2'}>
                      <span className="text-[11px] font-bold text-slate-500 dark:text-[#7B88A6] uppercase tracking-wider px-1 block">
                        {item.title}
                      </span>
                    </div>
                  )}

                  {item.kind === 'tx' && (
                    <div className="pb-3">
                      <TxListRow
                        tx={item.tx}
                        pockets={pockets}
                        language={language}
                        onSelect={setSelectedTransaction}
                      />
                    </div>
                  )}

                  {item.kind === 'addButton' && (
                    <div className="pt-2 pb-6 sm:pb-8">
                      <button
                        onClick={() => setActiveModal('recordActionSheet')}
                        className="w-full flex items-center justify-center space-x-2 py-3.5 rounded-[20px] bg-white dark:bg-[#161B29] text-slate-900 dark:text-white text-xs font-semibold hover:bg-slate-50 dark:hover:bg-[#1E253B] active:scale-[0.99] transition-colors shadow-sm cursor-pointer"
                      >
                        <Plus className="w-4 h-4 text-[#635BFF] stroke-[2.5]" />
                        <span>{t('add_custom_tx')}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
