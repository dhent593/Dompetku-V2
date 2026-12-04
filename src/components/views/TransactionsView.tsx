'use client';

import React, { useState, useRef, useMemo, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ChevronLeft,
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
} from 'lucide-react';
import { useFinance } from '@/context/FinanceContext';
import { useLanguage, TranslationKey } from '@/context/LanguageContext';
import { formatCurrency, formatTxDate, getTxPocketLabel, computeTxDateGroup, isInternalPocketTransfer } from '@/lib/utils';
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
  } = useFinance();
  const { t, language } = useLanguage();
  const [showSearchInput, setShowSearchInput] = useState(false);
  const [filterPeriod, setFilterPeriod] = useState<'all' | 'week' | 'month' | 'year'>('all');
  const [filterType, setFilterType] = useState<'all' | 'income' | 'expense'>('all');
  const [localSearch, setLocalSearch] = useState(searchQuery);

  const listScrollRef = useRef<HTMLDivElement>(null);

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

  const finalFiltered = useMemo(() => {
    const nowMs = Date.now();
    const nowDate = new Date();
    const oneDay = 24 * 60 * 60 * 1000;

    return filteredTransactions
      .filter((tx) => {
        if (filterPeriod !== 'all') {
          const txTime = tx.timestamp || (tx.date ? new Date(tx.date).getTime() : nowMs);
          const diffMs = nowMs - txTime;

          if (filterPeriod === 'week') {
            const isWithin7Days = diffMs <= 7 * oneDay;
            const dynamicGroup = computeTxDateGroup(tx.date);
            const isGroupWeek = ['TODAY', 'YESTERDAY', 'EARLIER THIS WEEK'].includes(dynamicGroup);
            if (!isWithin7Days && !isGroupWeek) return false;
          } else if (filterPeriod === 'month') {
            const isWithin30Days = diffMs <= 30 * oneDay;
            const txDate = new Date(txTime);
            const isSameMonth =
              txDate.getMonth() === nowDate.getMonth() &&
              txDate.getFullYear() === nowDate.getFullYear();
            if (!isWithin30Days && !isSameMonth) return false;
          } else if (filterPeriod === 'year') {
            const isWithin365Days = diffMs <= 365 * oneDay;
            const txDate = new Date(txTime);
            const isSameYear = txDate.getFullYear() === nowDate.getFullYear();
            if (!isWithin365Days && !isSameYear) return false;
          }
        }

        if (filterType !== 'all') {
          if (filterType === 'income' && tx.type !== 'income') return false;
          if (filterType === 'expense' && tx.type !== 'expense') return false;
        }

        return true;
      })
      .sort((a, b) => {
        const timeA = a.timestamp || (a.date ? new Date(`${a.date} ${a.time || '00:00'}`).getTime() : 0);
        const timeB = b.timestamp || (b.date ? new Date(`${b.date} ${b.time || '00:00'}`).getTime() : 0);
        return timeB - timeA;
      });
  }, [filteredTransactions, filterPeriod, filterType]);

  const virtualItems = useMemo<VirtualRowItem[]>(() => {
    if (finalFiltered.length === 0) return [];

    const grouped: Record<string, Transaction[]> = {};
    for (const tx of finalFiltered) {
      const group = computeTxDateGroup(tx.date);
      if (!grouped[group]) grouped[group] = [];
      grouped[group].push(tx);
    }

    const groupOrder = ['TODAY', 'YESTERDAY', 'EARLIER THIS WEEK', 'OLDER'];
    const groupLabelMap: Record<string, TranslationKey> = {
      TODAY: 'today',
      YESTERDAY: 'yesterday',
      'EARLIER THIS WEEK': 'earlier_this_week',
      OLDER: 'older',
    };

    const rows: VirtualRowItem[] = [];
    let isFirstGroup = true;
    for (const grpName of groupOrder) {
      const list = grouped[grpName];
      if (!list || list.length === 0) continue;
      const labelKey = groupLabelMap[grpName];
      const displayTitle = labelKey ? t(labelKey) : grpName;
      rows.push({ kind: 'header', id: `hdr_${grpName}`, title: displayTitle, isFirst: isFirstGroup });
      isFirstGroup = false;
      for (const tx of list) {
        rows.push({ kind: 'tx', id: `tx_${tx.id}`, tx });
      }
    }

    rows.push({ kind: 'addButton', id: 'add_tx_footer' });
    return rows;
  }, [finalFiltered, t]);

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

  const handleResetFilters = () => {
    setFilterPeriod('all');
    setFilterType('all');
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
          onClick={() => setShowSearchInput(!showSearchInput)}
          className={`w-10 h-10 rounded-full flex items-center justify-center transition-all shadow-sm cursor-pointer relative ${
            showSearchInput || filterPeriod !== 'all' || filterType !== 'all' || localSearch
              ? 'bg-[#635BFF] text-white'
              : 'bg-white dark:bg-[#181E2E] text-slate-700 dark:text-white/90 hover:bg-slate-50 dark:hover:bg-[#20283E] active:scale-95'
          }`}
          aria-label="Search & Filter"
        >
          <Search className="w-4 h-4 stroke-[2.2]" />
          {(filterPeriod !== 'all' || filterType !== 'all' || localSearch) && !showSearchInput && (
            <span className="w-2 h-2 rounded-full bg-emerald-400 absolute top-2 right-2 ring-2 ring-white dark:ring-[#0A0D15]" />
          )}
        </button>
      </div>

      {/* Expandable Search Input & Filter Menu (Fixed) */}
      <AnimatePresence>
        {showSearchInput && (
          <motion.div
            initial={{ opacity: 0, height: 0, y: -6 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={{ opacity: 0, height: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden flex-shrink-0"
          >
            <div className="p-3.5 rounded-[22px] bg-white dark:bg-[#141824] flex flex-col space-y-3 shadow-md">
              {/* Search Bar Input */}
              <div className="relative">
                <input
                  type="text"
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  placeholder={t('search_tx')}
                  className="w-full bg-slate-50 dark:bg-[#1C2233] border border-slate-200 dark:border-[#273047] text-slate-900 dark:text-white text-xs rounded-xl py-2.5 pl-9 pr-8 focus:outline-none focus:border-[#635BFF] transition-all placeholder:text-slate-400 dark:placeholder:text-[#64728E]"
                  autoFocus
                />
                <Search className="w-4 h-4 text-slate-400 dark:text-[#64728E] absolute left-3 top-3" />
                {localSearch && (
                  <button
                    onClick={() => {
                      setLocalSearch('');
                      setSearchQuery('');
                    }}
                    className="absolute right-3 top-2.5 text-slate-400 dark:text-[#64728E] hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Filter Section Header */}
              <div className="flex items-center justify-between pt-0.5">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-[#7B88A6] flex items-center space-x-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#635BFF]" />
                  <span>{t('filter_label')}</span>
                </span>

                {(filterPeriod !== 'all' || filterType !== 'all' || localSearch) && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="text-[11px] text-[#635BFF] hover:text-[#827CFF] font-medium cursor-pointer"
                  >
                    {language === 'id' ? 'Reset Filter' : 'Reset Filters'}
                  </button>
                )}
              </div>

              {/* Time Period Filter Pills (Semua, Minggu Ini, Bulan Ini, Tahun Ini) */}
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: 'all', label: t('filter_all') },
                  { id: 'week', label: t('filter_week') },
                  { id: 'month', label: t('filter_month') },
                  { id: 'year', label: t('filter_year') },
                ].map((item) => {
                  const isActive = filterPeriod === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setFilterPeriod(item.id as any)}
                      className={`py-1.5 px-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all text-center truncate ${
                        isActive
                          ? 'bg-[#635BFF] text-white shadow-sm'
                          : 'bg-slate-100 dark:bg-[#1C2233] text-slate-600 dark:text-[#7B88A6] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {/* Type Filter Pills (Semua, Pemasukan, Pengeluaran) */}
              <div className="flex items-center space-x-2 pt-0.5">
                {[
                  { id: 'all', label: language === 'id' ? 'Semua Tipe' : 'All Types' },
                  { id: 'income', label: language === 'id' ? '+ Pemasukan' : '+ Income' },
                  { id: 'expense', label: language === 'id' ? '- Pengeluaran' : '- Expense' },
                ].map((item) => {
                  const isActive = filterType === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setFilterType(item.id as any)}
                      className={`flex-1 py-1 px-2 rounded-lg text-[11px] font-medium cursor-pointer transition-all text-center ${
                        isActive
                          ? item.id === 'income'
                            ? 'bg-[#10B981] text-white font-semibold'
                            : item.id === 'expense'
                            ? 'bg-[#F43F5E] text-white font-semibold'
                            : 'bg-slate-800 dark:bg-[#273047] text-white font-semibold'
                          : 'bg-slate-100 dark:bg-[#1C2233]/70 text-slate-500 dark:text-[#64728E] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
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
            <p>{t('no_tx_found')}</p>
            {(filterPeriod !== 'all' || filterType !== 'all' || localSearch) && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs text-[#635BFF] hover:text-[#827CFF] font-semibold underline cursor-pointer"
              >
                {language === 'id' ? 'Reset Filter' : 'Reset Filters'}
              </button>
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
