'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Trash2,
  Edit3,
  Calendar,
  CreditCard,
  FileText,
  AlertTriangle,
  Wallet,
} from 'lucide-react';
import { useFinance } from '@/context/FinanceContext';
import { useLanguage } from '@/context/LanguageContext';
import {
  formatCurrency,
  formatNumberInput,
  parseNumberInput,
  formatTxDateTime,
  computeTxDateGroup,
  computeTxTimestamp,
  getCategoryIconName,
  getLocalDateString,
} from '@/lib/utils';
import { dataService } from '@/lib/dataService';
import { Transaction } from '@/types';
import { CustomDropdown } from '@/components/common/CustomDropdown';
import { snappyGelVariants, snappyBackdropVariants } from '@/lib/animationConfig';

export const TransactionDetailModal: React.FC = () => {
  const { selectedTransaction, setSelectedTransaction, updateTransaction, deleteTransaction, pockets } = useFinance();
  const { t, language } = useLanguage();
  const [isEditing, setIsEditing] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Form states
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<'income' | 'expense'>('expense');
  const [category, setCategory] = useState<Transaction['category']>('shopping');
  const [editPocketId, setEditPocketId] = useState<string>('none');
  const [editDestPocketId, setEditDestPocketId] = useState<string>('');
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (selectedTransaction) {
      setTitle(selectedTransaction.title);
      setAmount(formatNumberInput(selectedTransaction.amount));
      setType(selectedTransaction.type);
      setCategory(selectedTransaction.category);

      const isTransfer = selectedTransaction.category === 'transfer';
      const initialPocket = selectedTransaction.pocketId || (isTransfer && pockets.length > 0 ? pockets[0].id : 'none');
      setEditPocketId(initialPocket);

      const transferInfo = isTransfer
        ? dataService.resolveTransferPockets(selectedTransaction, pockets)
        : { sourcePocket: undefined, destPocket: undefined };

      const defaultDest = transferInfo.destPocket
        ? transferInfo.destPocket.id
        : pockets.find((p) => p.id !== initialPocket)?.id || '';

      setEditDestPocketId(defaultDest);
      setDate(selectedTransaction.date || getLocalDateString());
      setNote(selectedTransaction.note || '');
      setIsEditing(false);
      setShowDeleteConfirm(false);
      setEditError(null);
    }
    // Only reset form when switching to a different transaction
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTransaction?.id]);

  const isOpen = selectedTransaction !== null;

  const currentTransferInfo = selectedTransaction && selectedTransaction.category === 'transfer'
    ? dataService.resolveTransferPockets(selectedTransaction, pockets)
    : { sourcePocket: undefined, destPocket: undefined };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTransaction) return;
    setEditError(null);

    const num = parseNumberInput(amount);
    if (!title.trim()) {
      setEditError(language === 'id' ? 'Judul transaksi wajib diisi.' : 'Transaction title is required.');
      return;
    }
    if (isNaN(num) || num <= 0) {
      setEditError(language === 'id' ? 'Nominal transaksi harus lebih dari 0.' : 'Amount must be greater than 0.');
      return;
    }

    const updatedDate = date || selectedTransaction.date || getLocalDateString();
    const isTransfer = category === 'transfer';
    const nextType: Transaction['type'] = isTransfer ? 'expense' : type;
    let finalTitle = title.trim();

    if (isTransfer) {
      if (pockets.length < 2) {
        setEditError(language === 'id' ? 'Minimal butuh 2 kantong untuk transaksi transfer.' : 'At least 2 pockets are required for transfers.');
        return;
      }
      const srcId = editPocketId === 'none' ? pockets[0]?.id : editPocketId;
      const dstId = editDestPocketId || pockets.find((p) => p.id !== srcId)?.id;
      if (!srcId || !dstId || srcId === dstId) {
        setEditError(language === 'id' ? 'Kantong asal dan tujuan harus berbeda.' : 'Source and destination pockets must differ.');
        return;
      }
      const src = pockets.find((p) => p.id === srcId);
      const dst = pockets.find((p) => p.id === dstId);
      if (src && dst && (!title || title.startsWith('Pindah Dana'))) {
        finalTitle = `Pindah Dana: ${src.name} → ${dst.name}`;
      }
    }

    const resolvedPocketId = isTransfer
      ? (editPocketId === 'none' ? pockets[0]?.id : editPocketId)
      : editPocketId || 'none';

    const updates: Partial<Omit<Transaction, 'id'>> = {
      title: finalTitle,
      amount: num,
      type: nextType,
      category,
      pocketId: resolvedPocketId,
      recipient: isTransfer ? editDestPocketId : undefined,
      date: updatedDate,
      dateGroup: computeTxDateGroup(updatedDate),
      timestamp:
        updatedDate !== selectedTransaction.date
          ? computeTxTimestamp(updatedDate, selectedTransaction.timestamp)
          : selectedTransaction.timestamp,
      iconName: getCategoryIconName(category, nextType),
      note: note.trim(),
    };

    const validation = dataService.validateTransactionUpdate(selectedTransaction.id, updates);
    if (!validation.valid) {
      setEditError(validation.error || (language === 'id' ? 'Perubahan transaksi tidak valid.' : 'Invalid transaction update.'));
      return;
    }

    const updated = updateTransaction(selectedTransaction.id, updates);
    if (!updated) {
      setEditError(language === 'id' ? 'Gagal menyimpan perubahan transaksi.' : 'Failed to save transaction update.');
      return;
    }

    setIsEditing(false);
    setEditError(null);
    setSelectedTransaction(null);
  };

  const handleDelete = () => {
    if (!selectedTransaction) return;
    deleteTransaction(selectedTransaction.id);
    setShowDeleteConfirm(false);
    setSelectedTransaction(null);
  };

  const categories: { id: Transaction['category']; label: string }[] = [
    { id: 'food', label: language === 'id' ? 'Makanan & Minuman' : 'Food & Dining' },
    { id: 'shopping', label: t('shopping') },
    { id: 'bill', label: t('bill') },
    { id: 'salary', label: t('salary') },
    { id: 'travel', label: t('travel') },
    { id: 'entertainment', label: language === 'id' ? 'Hiburan & Hobi' : 'Entertainment' },
    { id: 'health', label: language === 'id' ? 'Kesehatan & Medis' : 'Health & Medical' },
    { id: 'education', label: language === 'id' ? 'Pendidikan & Kursus' : 'Education' },
    { id: 'family', label: language === 'id' ? 'Keluarga & Rumah Tangga' : 'Family & Household' },
    { id: 'gift', label: language === 'id' ? 'Hadiah, Amal & Donasi' : 'Gifts & Donations' },
    { id: 'investment', label: t('investment') },
    { id: 'transfer', label: t('transfer') },
    { id: 'other', label: language === 'id' ? 'Lain-lain' : 'Others' },
  ];

  return (
    <AnimatePresence>
      {isOpen && selectedTransaction && (
        <motion.div
          key="detail-backdrop"
          variants={snappyBackdropVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          onClick={() => {
            setSelectedTransaction(null);
            setIsEditing(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/75 backdrop-blur-[2px]"
        >
          <motion.div
            key="detail-modal"
            variants={snappyGelVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[24px] bg-white dark:bg-[#141824] p-6 shadow-2xl text-slate-900 dark:text-white relative transform-gpu will-change-transform"
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {isEditing ? t('edit_tx') : t('tx_details')}
              </h3>
              <button
                onClick={() => {
                  setSelectedTransaction(null);
                  setIsEditing(false);
                }}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-[#1C2233] dark:hover:bg-[#252E44] flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-[#7B88A6] dark:hover:text-white cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* View Mode */}
            {!isEditing ? (
              <div className="flex flex-col space-y-4 pt-4">
                {/* Hero Amount Card */}
                <div className="flex flex-col items-center py-4 px-3 bg-slate-50 dark:bg-[#111520] rounded-2xl">
                  <span className="text-xs font-medium text-slate-500 dark:text-[#7B88A6] capitalize">
                    {selectedTransaction.category}
                  </span>
                  <div
                    className={`text-2xl font-black mt-1 tracking-tight ${
                      selectedTransaction.category === 'transfer'
                        ? 'text-slate-800 dark:text-slate-100'
                        : selectedTransaction.type === 'income'
                        ? 'text-[#10B981]'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {selectedTransaction.category === 'transfer'
                      ? formatCurrency(selectedTransaction.amount)
                      : selectedTransaction.type === 'income'
                      ? `+${formatCurrency(selectedTransaction.amount)}`
                      : `-${formatCurrency(selectedTransaction.amount)}`}
                  </div>
                  <span className="text-sm font-semibold text-slate-700 dark:text-white/90 mt-1">
                    {selectedTransaction.title}
                  </span>
                </div>

                {/* Details Rows */}
                <div className="flex flex-col space-y-2 text-xs">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#1C2233]/60">
                    <span className="text-slate-500 dark:text-[#7B88A6] flex items-center space-x-2">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{t('date_time')}</span>
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-white">
                      {formatTxDateTime(selectedTransaction.date, selectedTransaction.time, language)}
                    </span>
                  </div>

                  {selectedTransaction.category === 'transfer' ? (
                    <>
                      <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#1C2233]/60">
                        <span className="text-slate-500 dark:text-[#7B88A6] flex items-center space-x-2">
                          <Wallet className="w-3.5 h-3.5" />
                          <span>{language === 'id' ? 'Kantong Asal' : 'Source Pocket'}</span>
                        </span>
                        <span className="font-semibold text-slate-800 dark:text-white">
                          Kantong {currentTransferInfo.sourcePocket?.name || selectedTransaction.pocketName || 'Asal'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#1C2233]/60">
                        <span className="text-slate-500 dark:text-[#7B88A6] flex items-center space-x-2">
                          <Wallet className="w-3.5 h-3.5" />
                          <span>{language === 'id' ? 'Kantong Tujuan' : 'Destination Pocket'}</span>
                        </span>
                        <span className="font-semibold text-slate-800 dark:text-white">
                          Kantong {currentTransferInfo.destPocket?.name || 'Tujuan'}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#1C2233]/60">
                      <span className="text-slate-500 dark:text-[#7B88A6] flex items-center space-x-2">
                        <Wallet className="w-3.5 h-3.5" />
                        <span>
                          {selectedTransaction.type === 'income'
                            ? language === 'id'
                              ? 'Kantong Tujuan'
                              : 'Target Pocket'
                            : language === 'id'
                            ? 'Kantong Digunakan'
                            : 'Pocket Used'}
                        </span>
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-white">
                        {selectedTransaction.pocketName
                          ? `Kantong ${selectedTransaction.pocketName}`
                          : pockets.find((p) => p.id === selectedTransaction.pocketId)?.name
                          ? `Kantong ${pockets.find((p) => p.id === selectedTransaction.pocketId)?.name}`
                          : pockets[0]
                          ? `Kantong ${pockets[0].name}`
                          : 'Kantong'}
                      </span>
                    </div>
                  )}

                  {selectedTransaction.note && (
                    <div className="flex flex-col p-3 rounded-xl bg-slate-50 dark:bg-[#1C2233]/60 space-y-1">
                      <span className="text-slate-500 dark:text-[#7B88A6] flex items-center space-x-2">
                        <FileText className="w-3.5 h-3.5" />
                        <span>{t('note_label')}</span>
                      </span>
                      <span className="text-slate-800 dark:text-white/90 font-medium">
                        {selectedTransaction.note}
                      </span>
                    </div>
                  )}
                </div>

                {/* Delete Confirmation Box */}
                {showDeleteConfirm ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="bg-red-50 dark:bg-red-950/40 p-3.5 rounded-2xl flex flex-col space-y-2 mt-2"
                  >
                    <div className="flex items-center space-x-2 text-xs text-red-700 dark:text-red-300 font-semibold">
                      <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 flex-shrink-0" />
                      <span>{t('delete_confirm_title')}</span>
                    </div>
                    <p className="text-[11px] text-red-600 dark:text-red-300/80">
                      {t('delete_confirm_desc')}
                    </p>
                    <div className="flex items-center space-x-2 pt-1">
                      <button
                        onClick={handleDelete}
                        className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer transition-colors shadow-sm"
                      >
                        {t('yes_delete')}
                      </button>
                      <button
                        onClick={() => setShowDeleteConfirm(false)}
                        className="flex-1 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-[#1C2233] dark:hover:bg-[#252E44] text-slate-700 dark:text-[#7B88A6] hover:text-slate-900 dark:hover:text-white text-xs font-semibold cursor-pointer transition-colors"
                      >
                        {t('cancel')}
                      </button>
                    </div>
                  </motion.div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.96 }}
                      onClick={() => setIsEditing(true)}
                      className="flex items-center justify-center space-x-2 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#1C2233] dark:hover:bg-[#252E44] text-slate-800 dark:text-white text-xs font-semibold active:scale-95 transition-all cursor-pointer shadow-sm"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-slate-500 dark:text-[#7B88A6]" />
                      <span>{t('edit_tx')}</span>
                    </motion.button>

                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.96 }}
                      onClick={() => setShowDeleteConfirm(true)}
                      className="flex items-center justify-center space-x-2 py-3 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-semibold active:scale-95 transition-all cursor-pointer shadow-sm"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                      <span>{t('delete_tx')}</span>
                    </motion.button>
                  </div>
                )}
              </div>
            ) : (
              /* Edit Form */
              <form onSubmit={handleSaveEdit} className="flex flex-col space-y-3 pt-4">
                {category !== 'transfer' && (
                  <div>
                    <label className="text-[11px] text-slate-700 dark:text-[#7B88A6] font-medium block mb-1.5">
                      {language === 'id' ? 'Tipe Transaksi' : 'Transaction Type'}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setType('expense')}
                        className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center space-x-1.5 active:scale-95 ${
                          type === 'expense'
                            ? 'bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-400 shadow-xs'
                            : 'bg-slate-50 dark:bg-[#181E2E] border-slate-200 dark:border-[#273047] text-slate-500 dark:text-[#7B88A6] hover:bg-slate-100 dark:hover:bg-[#1F263B]'
                        }`}
                      >
                        <span>{t('expense_type')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setType('income')}
                        className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center space-x-1.5 active:scale-95 ${
                          type === 'income'
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400 shadow-xs'
                            : 'bg-slate-50 dark:bg-[#181E2E] border-slate-200 dark:border-[#273047] text-slate-500 dark:text-[#7B88A6] hover:bg-slate-100 dark:hover:bg-[#1F263B]'
                        }`}
                      >
                        <span>{t('income_type')}</span>
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <label className="text-[11px] text-slate-700 dark:text-[#7B88A6] font-medium block mb-1">
                    {t('title_label')}
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#1C2233] border border-slate-200 dark:border-[#273047] rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#635BFF] transition-colors"
                    required
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-700 dark:text-[#7B88A6] font-medium block mb-1">
                    {t('amount_label')}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={amount}
                    onChange={(e) => {
                      setAmount(formatNumberInput(e.target.value));
                      setEditError(null);
                    }}
                    className="w-full bg-slate-50 dark:bg-[#1C2233] border border-slate-200 dark:border-[#273047] rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#635BFF] transition-colors"
                    required
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-700 dark:text-[#7B88A6] font-medium block mb-1">
                    {t('category_label')}
                  </label>
                  <CustomDropdown
                    value={category}
                    onChange={(val) => {
                      const nextCat = val as Transaction['category'];
                      setCategory(nextCat);
                      setEditError(null);
                      if (nextCat === 'transfer' && pockets.length >= 2) {
                        const validSrc = editPocketId && editPocketId !== 'none' ? editPocketId : pockets[0].id;
                        setEditPocketId(validSrc);
                        if (!editDestPocketId || editDestPocketId === validSrc) {
                          const other = pockets.find((p) => p.id !== validSrc);
                          if (other) setEditDestPocketId(other.id);
                        }
                      }
                    }}
                    options={categories.map((c) => ({
                      value: c.id,
                      label: c.label,
                    }))}
                    placeholder={t('category_label')}
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-700 dark:text-[#7B88A6] font-medium block mb-1">
                    {language === 'id' ? 'Tanggal Transaksi' : 'Transaction Date'}
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => {
                      setDate(e.target.value);
                      setEditError(null);
                    }}
                    className="w-full bg-slate-50 dark:bg-[#1C2233] border border-slate-200 dark:border-[#273047] rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#635BFF] transition-colors"
                    required
                  />
                </div>

                {category === 'transfer' ? (
                  <>
                    <div>
                      <label className="text-[11px] text-slate-700 dark:text-[#7B88A6] font-medium block mb-1">
                        {language === 'id' ? 'Kantong Asal' : 'Source Pocket'}
                      </label>
                      <CustomDropdown
                        value={editPocketId === 'none' ? (pockets[0]?.id || '') : editPocketId}
                        onChange={(newSource) => {
                          setEditPocketId(newSource);
                          setEditError(null);
                          if (editDestPocketId === newSource) {
                            const other = pockets.find((p) => p.id !== newSource);
                            if (other) setEditDestPocketId(other.id);
                          }
                        }}
                        options={pockets.map((pkt) => ({
                          value: pkt.id,
                          label: `Kantong ${pkt.name}`,
                          badge: `Saldo: ${formatCurrency(pkt.balance)}`,
                        }))}
                        placeholder={language === 'id' ? 'Pilih Kantong Asal' : 'Select Source Pocket'}
                      />
                    </div>

                    <div>
                      <label className="text-[11px] text-slate-700 dark:text-[#7B88A6] font-medium block mb-1">
                        {language === 'id' ? 'Kantong Tujuan' : 'Destination Pocket'}
                      </label>
                      <CustomDropdown
                        value={editDestPocketId}
                        onChange={(val) => {
                          setEditDestPocketId(val);
                          setEditError(null);
                        }}
                        options={pockets
                          .filter((p) => p.id !== (editPocketId === 'none' ? pockets[0]?.id : editPocketId))
                          .map((pkt) => ({
                            value: pkt.id,
                            label: `Kantong ${pkt.name}`,
                            badge: `Saldo: ${formatCurrency(pkt.balance)}`,
                          }))}
                        placeholder={language === 'id' ? 'Pilih Kantong Tujuan' : 'Select Destination Pocket'}
                      />
                    </div>
                  </>
                ) : (
                  <div>
                    <label className="text-[11px] text-slate-700 dark:text-[#7B88A6] font-medium block mb-1">
                      {type === 'income'
                        ? language === 'id'
                          ? 'Kantong Tujuan'
                          : 'Target Pocket'
                        : language === 'id'
                        ? 'Kantong Digunakan'
                        : 'Pocket Used'}
                    </label>
                    <CustomDropdown
                      value={editPocketId}
                      onChange={(val) => {
                        setEditPocketId(val);
                        setEditError(null);
                      }}
                      options={[
                        {
                          value: 'none',
                          label: language === 'id' ? 'Pembayaran Manual / Tanpa Kantong' : 'Manual / No Pocket',
                        },
                        ...pockets.map((pkt) => ({
                          value: pkt.id,
                          label: `Kantong ${pkt.name}`,
                          badge: `Saldo: ${formatCurrency(pkt.balance)}`,
                        })),
                      ]}
                      placeholder={
                        type === 'income'
                          ? language === 'id'
                            ? 'Kantong Tujuan'
                            : 'Target Pocket'
                          : language === 'id'
                          ? 'Kantong Digunakan'
                          : 'Pocket Used'
                      }
                    />
                  </div>
                )}

                <div>
                  <label className="text-[11px] text-slate-700 dark:text-[#7B88A6] font-medium block mb-1">
                    {t('note_label')}
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Opsional / Optional note"
                    className="w-full bg-slate-50 dark:bg-[#1C2233] border border-slate-200 dark:border-[#273047] rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#64728E] focus:outline-none focus:border-[#635BFF] transition-colors"
                  />
                </div>

                {editError && (
                  <div className="flex items-center space-x-2 text-xs text-red-700 bg-red-50 dark:text-red-400 dark:bg-red-950/40 p-2.5 rounded-xl border border-red-200/60 dark:border-red-900/40">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    <span>{editError}</span>
                  </div>
                )}

                <div className="flex space-x-2 pt-2">
                  <button
                    type="submit"
                    className="flex-1 py-2.5 rounded-xl bg-[#635BFF] hover:bg-[#564EE6] text-white text-xs font-bold active:scale-95 transition-all cursor-pointer shadow-sm"
                  >
                    {t('save_changes')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditing(false);
                      setEditError(null);
                    }}
                    className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#1C2233] dark:hover:bg-[#252E44] text-slate-700 dark:text-[#7B88A6] hover:text-slate-900 dark:hover:text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    {t('cancel')}
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
