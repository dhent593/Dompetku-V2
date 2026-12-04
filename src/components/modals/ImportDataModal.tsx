'use client';

import React, { useState, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Upload,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Loader2,
  ArrowRightLeft,
  Wallet,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useFinance } from '@/context/FinanceContext';
import { useLanguage } from '@/context/LanguageContext';
import { snappyGelVariants, snappyBackdropVariants } from '@/lib/animationConfig';
import { formatCurrency, formatNumberInput, parseNumberInput, formatTxDate } from '@/lib/utils';
import { dataService } from '@/lib/dataService';
import {
  parseImportFile,
  downloadExcelImportTemplate,
  DetectedPocketConfig,
  ImportParseResult,
} from '@/lib/excelImport';
import { CustomDropdown } from '@/components/common/CustomDropdown';
import type { BatchImportNewPocketInput, BatchImportTransactionInput } from '@/types';

interface PocketMappingState extends DetectedPocketConfig {
  mergeTargetKey?: string; // when action === 'create' is redirected to another detected new pocket
}

export const ImportDataModal: React.FC = () => {
  const {
    activeModal,
    setActiveModal,
    pockets,
    transactions,
    importTransactions,
    isMonthLoaded,
    ensureMonthLoaded,
  } = useFinance();
  const { language, t } = useLanguage();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<'upload' | 'preview' | 'success'>('upload');
  const [fileName, setFileName] = useState('');
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [parseResult, setParseResult] = useState<ImportParseResult | null>(null);
  const [pocketMappings, setPocketMappings] = useState<PocketMappingState[]>([]);
  const [adjustBalances, setAdjustBalances] = useState(true);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [showErrors, setShowErrors] = useState(false);
  const [importSummary, setImportSummary] = useState<{ importedCount: number; createdPocketsCount: number } | null>(
    null
  );

  const isOpen = activeModal === 'importData';

  const resetModalState = () => {
    setStep('upload');
    setFileName('');
    setParsing(false);
    setImporting(false);
    setError(null);
    setParseResult(null);
    setPocketMappings([]);
    setAdjustBalances(true);
    setSkipDuplicates(true);
    setShowErrors(false);
    setImportSummary(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    if (importing || parsing) return;
    resetModalState();
    setActiveModal(null);
  };

  const handleDownloadTemplate = async () => {
    setError(null);
    try {
      await downloadExcelImportTemplate(pockets, language);
    } catch (err) {
      console.error('Failed to download template:', err);
      setError(language === 'id' ? 'Gagal membuat file template Excel.' : 'Failed to generate Excel template.');
    }
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setParsing(true);
    setFileName(file.name);

    try {
      let parsed = await parseImportFile(file, pockets, transactions, language);
      if (parsed.rows.length === 0) {
        setError(
          language === 'id'
            ? 'Tidak ada baris data yang ditemukan di bawah header.'
            : 'No data rows found below the header row.'
        );
        setParsing(false);
        return;
      }

      // Ensure older months present in the spreadsheet are fetched for accurate duplicate detection
      const missingMonths = Array.from(
        new Set(
          parsed.rows
            .map((r) => (r.date && r.date.length >= 7 ? r.date.slice(0, 7) : ''))
            .filter((ym) => ym && !isMonthLoaded(ym))
        )
      );
      if (missingMonths.length > 0) {
        await Promise.all(missingMonths.map((ym) => ensureMonthLoaded(ym)));
        parsed = await parseImportFile(file, pockets, dataService.getTransactions(), language);
      }

      setParseResult(parsed);
      setPocketMappings(parsed.detectedPockets.map((p) => ({ ...p })));
      setStep('preview');
    } catch (err: any) {
      setError(err?.message || (language === 'id' ? 'Gagal membaca file.' : 'Failed to parse file.'));
    } finally {
      setParsing(false);
    }
  };

  const mappingByKey = useMemo(() => {
    const map = new Map<string, PocketMappingState>();
    for (const m of pocketMappings) {
      map.set(m.key, m);
    }
    return map;
  }, [pocketMappings]);

  const resolveEffectivePocketRef = (key: string): string => {
    if (!key) return '';
    const cfg = mappingByKey.get(key);
    if (!cfg) return '';
    if (cfg.action === 'none') return '';
    if (cfg.action === 'existing' && cfg.targetPocketId) {
      return `id:${cfg.targetPocketId}`;
    }
    if (cfg.action === 'create') {
      if (cfg.mergeTargetKey) {
        const target = mappingByKey.get(cfg.mergeTargetKey);
        if (!target || target.action === 'none') return '';
        if (target.action === 'existing' && target.targetPocketId) {
          return `id:${target.targetPocketId}`;
        }
        return `new:${target.mergeTargetKey || target.key}`;
      }
      return `new:${cfg.key}`;
    }
    return '';
  };

  const validRows = useMemo(() => {
    if (!parseResult) return [];
    return parseResult.rows.filter((r) => r.status === 'valid' || (!skipDuplicates && r.status === 'duplicate'));
  }, [parseResult, skipDuplicates]);

  const errorRows = useMemo(() => {
    if (!parseResult) return [];
    return parseResult.rows.filter((r) => r.status === 'error');
  }, [parseResult]);

  const duplicateCount = useMemo(() => {
    if (!parseResult) return 0;
    return parseResult.rows.filter((r) => r.status === 'duplicate').length;
  }, [parseResult]);

  const kindStats = useMemo(() => {
    let incomeCount = 0;
    let expenseCount = 0;
    let transferCount = 0;
    let totalIncome = 0;
    let totalExpense = 0;
    for (const r of validRows) {
      if (r.kind === 'income') {
        incomeCount++;
        totalIncome += r.amount;
      } else if (r.kind === 'transfer') {
        transferCount++;
      } else {
        expenseCount++;
        totalExpense += r.amount;
      }
    }
    return { incomeCount, expenseCount, transferCount, totalIncome, totalExpense };
  }, [validRows]);

  // Simulate balance impact per effective target pocket (existing or newly created)
  const pocketBalanceSimulations = useMemo(() => {
    const simMap = new Map<
      string,
      {
        ref: string;
        name: string;
        isNew: boolean;
        startingBalance: number;
        incoming: number;
        outgoing: number;
        estimatedEnding: number;
      }
    >();

    for (const p of pockets) {
      const ref = `id:${p.id}`;
      simMap.set(ref, {
        ref,
        name: p.name,
        isNew: false,
        startingBalance: p.balance,
        incoming: 0,
        outgoing: 0,
        estimatedEnding: p.balance,
      });
    }

    for (const cfg of pocketMappings) {
      if (cfg.action === 'create' && !cfg.mergeTargetKey) {
        const ref = `new:${cfg.key}`;
        const initBal = Math.max(0, Math.round(cfg.initialBalance || 0));
        simMap.set(ref, {
          ref,
          name: cfg.displayName,
          isNew: true,
          startingBalance: initBal,
          incoming: 0,
          outgoing: 0,
          estimatedEnding: initBal,
        });
      }
    }

    for (const r of validRows) {
      if (r.kind === 'transfer') {
        const srcRef = resolveEffectivePocketRef(r.sourcePocketKey);
        const dstRef = resolveEffectivePocketRef(r.destPocketKey);
        if (srcRef && dstRef && srcRef !== dstRef) {
          const srcSim = simMap.get(srcRef);
          const dstSim = simMap.get(dstRef);
          if (srcSim) srcSim.outgoing += r.amount;
          if (dstSim) dstSim.incoming += r.amount;
        }
      } else if (r.kind === 'income') {
        const dstRef = resolveEffectivePocketRef(r.destPocketKey);
        const dstSim = dstRef ? simMap.get(dstRef) : undefined;
        if (dstSim) dstSim.incoming += r.amount;
      } else {
        const srcRef = resolveEffectivePocketRef(r.sourcePocketKey);
        const srcSim = srcRef ? simMap.get(srcRef) : undefined;
        if (srcSim) srcSim.outgoing += r.amount;
      }
    }

    for (const sim of Array.from(simMap.values())) {
      sim.estimatedEnding = adjustBalances
        ? sim.startingBalance + sim.incoming - sim.outgoing
        : sim.startingBalance;
    }

    return simMap;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pockets, pocketMappings, validRows, adjustBalances]);

  const negativePockets = useMemo(() => {
    if (!adjustBalances) return [];
    return Array.from(pocketBalanceSimulations.values()).filter(
      (s) => s.estimatedEnding < 0 && (s.isNew || s.incoming > 0 || s.outgoing > 0)
    );
  }, [pocketBalanceSimulations, adjustBalances]);

  const handleMappingChange = (key: string, dropdownVal: string) => {
    setPocketMappings((prev) =>
      prev.map((m) => {
        if (m.key === key) {
          if (dropdownVal === '__create__') {
            return { ...m, action: 'create', targetPocketId: '', mergeTargetKey: undefined };
          }
          if (dropdownVal === 'none') {
            return { ...m, action: 'none', targetPocketId: '', mergeTargetKey: undefined };
          }
          if (dropdownVal.startsWith('merge:')) {
            return { ...m, action: 'create', targetPocketId: '', mergeTargetKey: dropdownVal.slice(6) };
          }
          if (dropdownVal.startsWith('id:')) {
            return { ...m, action: 'existing', targetPocketId: dropdownVal.slice(3), mergeTargetKey: undefined };
          }
          return m;
        }
        // Keep any entries merged into `key` in sync if `key` is no longer a primary new pocket
        if (m.mergeTargetKey === key) {
          if (dropdownVal === 'none') {
            return { ...m, action: 'none', targetPocketId: '', mergeTargetKey: undefined };
          }
          if (dropdownVal.startsWith('id:')) {
            return { ...m, action: 'existing', targetPocketId: dropdownVal.slice(3), mergeTargetKey: undefined };
          }
          if (dropdownVal.startsWith('merge:')) {
            return { ...m, mergeTargetKey: dropdownVal.slice(6) };
          }
        }
        return m;
      })
    );
    setError(null);
  };

  const handleInitialBalanceChange = (key: string, val: string) => {
    const num = parseNumberInput(val);
    setPocketMappings((prev) =>
      prev.map((m) => (m.key === key ? { ...m, initialBalance: num } : m))
    );
    setError(null);
  };

  const handleExecuteImport = async () => {
    if (validRows.length === 0) return;
    if (adjustBalances && negativePockets.length > 0) {
      const names = negativePockets.map((p) => `"${p.name}"`).join(', ');
      setError(
        language === 'id'
          ? `Saldo akhir kantong ${names} minus. Silakan isi Saldo Awal yang cukup atau pilih mode Hanya Impor Riwayat.`
          : `Ending balance for ${names} is negative. Add sufficient Initial Balance or choose History Only mode.`
      );
      return;
    }

    setImporting(true);
    setError(null);

    try {
      const newPockets: BatchImportNewPocketInput[] = pocketMappings
        .filter((m) => m.action === 'create' && !m.mergeTargetKey)
        .map((m) => ({
          tempKey: m.key,
          name: m.displayName,
          initialBalance: Math.max(0, Math.round(m.initialBalance || 0)),
          color: m.color,
          iconName: m.iconName,
        }));

      const txPayload: BatchImportTransactionInput[] = validRows.map((r) => {
        if (r.kind === 'transfer') {
          const srcRef = resolveEffectivePocketRef(r.sourcePocketKey);
          const dstRef = resolveEffectivePocketRef(r.destPocketKey);
          const isInternal = Boolean(srcRef && dstRef && srcRef !== dstRef);
          return {
            title: r.title,
            category: isInternal ? 'transfer' : r.category,
            amount: r.amount,
            type: 'expense',
            date: r.date,
            note: r.note,
            pocketRef: srcRef,
            recipientRef: isInternal ? dstRef : undefined,
            isInternalTransfer: isInternal,
          };
        }

        const pocketRef =
          r.kind === 'income'
            ? resolveEffectivePocketRef(r.destPocketKey)
            : resolveEffectivePocketRef(r.sourcePocketKey);

        return {
          title: r.title,
          category: r.category,
          amount: r.amount,
          type: r.type,
          date: r.date,
          note: r.note,
          pocketRef,
          isInternalTransfer: false,
        };
      });

      const res = await importTransactions({
        newPockets,
        transactions: txPayload,
        adjustPocketBalances: adjustBalances,
      });

      if (!res.ok) {
        setError(res.error || (language === 'id' ? 'Gagal mengimpor transaksi.' : 'Failed to import transactions.'));
        setImporting(false);
        return;
      }

      setImportSummary({
        importedCount: res.importedCount,
        createdPocketsCount: res.createdPocketsCount,
      });
      setStep('success');
    } catch (err: any) {
      setError(err?.message || (language === 'id' ? 'Terjadi kesalahan saat mengimpor.' : 'Import failed.'));
    } finally {
      setImporting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="import-data-backdrop"
          variants={snappyBackdropVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          onClick={handleClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/75 backdrop-blur-[2px]"
        >
          <motion.div
            key="import-data-modal"
            variants={snappyGelVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[24px] bg-white dark:bg-[#141824] p-6 shadow-2xl text-slate-900 dark:text-white relative max-h-[90vh] overflow-y-auto transform-gpu will-change-transform"
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#1C2233] flex items-center justify-center text-slate-700 dark:text-white/90">
                  <FileSpreadsheet className="w-5 h-5 stroke-[2.2]" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                    {t('import_data')}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-[#7B88A6]">
                    {language === 'id' ? 'Migrasi dari file Excel (.xlsx) atau CSV' : 'Migrate from Excel (.xlsx) or CSV'}
                  </p>
                </div>
              </div>
              <button
                onClick={handleClose}
                disabled={importing || parsing}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-[#1C2233] dark:hover:bg-[#252E44] flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-[#7B88A6] dark:hover:text-white cursor-pointer transition-colors disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* STEP 1: Upload & Template */}
            {step === 'upload' && (
              <div className="flex flex-col space-y-4 pt-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  className="hidden"
                  onChange={(e) => handleFileSelected(e.target.files?.[0])}
                />

                <button
                  type="button"
                  disabled={parsing}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full border-2 border-dashed border-slate-200 dark:border-[#2B344D] hover:border-[#635BFF] dark:hover:border-[#635BFF] rounded-2xl p-6 flex flex-col items-center justify-center space-y-2.5 bg-slate-50/70 dark:bg-[#111520] transition-colors cursor-pointer group"
                >
                  <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-[#635BFF]/15 flex items-center justify-center text-[#635BFF] group-hover:scale-105 transition-transform">
                    {parsing ? <Loader2 className="w-6 h-6 animate-spin" /> : <Upload className="w-6 h-6 stroke-[2]" />}
                  </div>
                  <div className="text-center">
                    <p className="text-xs font-bold text-slate-800 dark:text-white">
                      {parsing
                        ? language === 'id'
                          ? 'Membaca & menganalisis file...'
                          : 'Parsing & analyzing file...'
                        : language === 'id'
                        ? 'Pilih File Excel (.xlsx) atau CSV'
                        : 'Select Excel (.xlsx) or CSV File'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-[#7B88A6] mt-0.5">
                      {language === 'id'
                        ? 'Mendukung kolom Jenis, Nominal, Kantong Asal/Tujuan, Kategori, Tanggal, Keterangan'
                        : 'Supports Type, Amount, Source/Destination Pocket, Category, Date, Notes'}
                    </p>
                  </div>
                </button>

                {/* Info Hint */}
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#1C2233]/70 space-y-1.5 text-[11px] text-slate-600 dark:text-[#9AA5BE]">
                  <p className="font-semibold text-slate-800 dark:text-white">
                    {language === 'id'
                      ? 'Kantong Otomatis & Saldo Awal Didukung'
                      : 'Auto Pocket Creation & Initial Balance Supported'}
                  </p>
                  <p className="leading-relaxed">
                    {language === 'id'
                      ? 'Belum punya kantong yang sama di MyPocket? Tenang, setelah memilih file Anda bisa langsung membuat kantong otomatis beserta mengisi Saldo Awal masing-masing.'
                      : 'No need to pre-create pockets. You can auto-create pockets and set their Initial Balances in the next preview step.'}
                  </p>
                </div>

                {error && (
                  <div className="flex items-start space-x-2 text-xs text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-950/40 p-3 rounded-xl border border-red-200/60 dark:border-red-900/40">
                    <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Download Template */}
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#1C2233] dark:hover:bg-[#252E44] text-slate-700 dark:text-white text-xs font-semibold flex items-center justify-center space-x-2 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#635BFF]" />
                  <span>{language === 'id' ? 'Unduh Template Excel (.xlsx)' : 'Download Excel Template (.xlsx)'}</span>
                </button>
              </div>
            )}

            {/* STEP 2: Preview & Pocket Mapping */}
            {step === 'preview' && parseResult && (
              <div className="flex flex-col space-y-4 pt-2">
                {/* File Pill */}
                <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#111520]">
                  <div className="min-w-0 pr-2">
                    <p className="text-xs font-bold text-slate-800 dark:text-white truncate">{fileName}</p>
                    <p className="text-[10px] text-slate-500 dark:text-[#7B88A6]">
                      {parseResult.detectedSheetName ? `Sheet: ${parseResult.detectedSheetName} • ` : ''}
                      {parseResult.rows.length} {language === 'id' ? 'baris terbaca' : 'rows detected'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={resetModalState}
                    className="text-[11px] font-bold text-[#635BFF] hover:underline flex-shrink-0 cursor-pointer"
                  >
                    {language === 'id' ? 'Ganti File' : 'Change File'}
                  </button>
                </div>

                {/* Summary Badges */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/25">
                    <span className="text-[10px] text-emerald-700 dark:text-emerald-300 font-medium block">
                      {language === 'id' ? 'Pemasukan' : 'Income'}
                    </span>
                    <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                      {kindStats.incomeCount}x
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/25">
                    <span className="text-[10px] text-rose-700 dark:text-rose-300 font-medium block">
                      {language === 'id' ? 'Pengeluaran' : 'Expense'}
                    </span>
                    <span className="text-xs font-extrabold text-rose-600 dark:text-rose-400">
                      {kindStats.expenseCount}x
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/25">
                    <span className="text-[10px] text-indigo-700 dark:text-indigo-300 font-medium block">
                      {language === 'id' ? 'Transfer' : 'Transfers'}
                    </span>
                    <span className="text-xs font-extrabold text-[#635BFF]">
                      {kindStats.transferCount}x
                    </span>
                  </div>
                </div>

                {/* Error & Duplicate Indicators */}
                {(errorRows.length > 0 || duplicateCount > 0) && (
                  <div className="flex flex-col space-y-2">
                    {duplicateCount > 0 && (
                      <label className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/25 text-xs cursor-pointer">
                        <span className="text-amber-800 dark:text-amber-300 font-medium">
                          {language === 'id'
                            ? `${duplicateCount} baris terdeteksi duplikat (Lewati otomatis)`
                            : `${duplicateCount} duplicate rows detected (Skip)`}
                        </span>
                        <input
                          type="checkbox"
                          checked={skipDuplicates}
                          onChange={(e) => setSkipDuplicates(e.target.checked)}
                          className="w-4 h-4 accent-[#635BFF] rounded cursor-pointer"
                        />
                      </label>
                    )}

                    {errorRows.length > 0 && (
                      <div className="rounded-xl bg-red-50 dark:bg-red-950/30 p-2.5 text-xs">
                        <button
                          type="button"
                          onClick={() => setShowErrors((p) => !p)}
                          className="w-full flex items-center justify-between text-red-700 dark:text-red-300 font-semibold cursor-pointer"
                        >
                          <span className="flex items-center space-x-1.5">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>
                              {errorRows.length}{' '}
                              {language === 'id' ? 'baris bermasalah (akan dilewati)' : 'invalid rows (will be skipped)'}
                            </span>
                          </span>
                          {showErrors ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                        {showErrors && (
                          <div className="mt-2 space-y-1 max-h-28 overflow-y-auto text-[11px] text-red-600 dark:text-red-300/90">
                            {errorRows.map((er) => (
                              <div key={er.rowNumber}>
                                Baris {er.rowNumber}: {er.errorMessage}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Balance Impact Mode */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-[#7B88A6] block">
                    {language === 'id' ? 'Mode Penyesuaian Saldo Kantong' : 'Pocket Balance Adjustment Mode'}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAdjustBalances(true);
                        setError(null);
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        adjustBalances
                          ? 'border-[#635BFF] bg-indigo-50/70 dark:bg-[#635BFF]/15'
                          : 'border-slate-200 dark:border-[#273047] bg-slate-50 dark:bg-[#111520]'
                      }`}
                    >
                      <span className="text-xs font-bold block text-slate-900 dark:text-white">
                        {language === 'id' ? 'Sesuaikan Saldo' : 'Adjust Balances'}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-[#7B88A6] leading-tight block mt-0.5">
                        {language === 'id'
                          ? 'Hitung saldo akhir dari Saldo Awal + transaksi Excel'
                          : 'Compute balances from Initial + imported rows'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAdjustBalances(false);
                        setError(null);
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        !adjustBalances
                          ? 'border-[#635BFF] bg-indigo-50/70 dark:bg-[#635BFF]/15'
                          : 'border-slate-200 dark:border-[#273047] bg-slate-50 dark:bg-[#111520]'
                      }`}
                    >
                      <span className="text-xs font-bold block text-slate-900 dark:text-white">
                        {language === 'id' ? 'Riwayat Saja' : 'History Only'}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-[#7B88A6] leading-tight block mt-0.5">
                        {language === 'id'
                          ? 'Catat histori saja tanpa ubah saldo saat ini'
                          : 'Record history only without changing balances'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Detected Pockets Mapping & Initial Balance */}
                {pocketMappings.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-[#7B88A6]">
                        {language === 'id'
                          ? `Mapping Kantong & Saldo Awal (${pocketMappings.length})`
                          : `Pocket Mapping & Initial Balance (${pocketMappings.length})`}
                      </label>
                    </div>

                    <div className="space-y-2.5">
                      {pocketMappings.map((cfg) => {
                        const effectiveRef = resolveEffectivePocketRef(cfg.key);
                        const sim = effectiveRef ? pocketBalanceSimulations.get(effectiveRef) : undefined;
                        const isCreatingPrimary = cfg.action === 'create' && !cfg.mergeTargetKey;
                        const dropdownValue =
                          cfg.action === 'none'
                            ? 'none'
                            : cfg.action === 'existing' && cfg.targetPocketId
                            ? `id:${cfg.targetPocketId}`
                            : cfg.mergeTargetKey
                            ? `merge:${cfg.mergeTargetKey}`
                            : '__create__';

                        const dropdownOptions = [
                          {
                            value: '__create__',
                            label:
                              language === 'id'
                                ? `+ Buat Kantong Baru: "${cfg.displayName}"`
                                : `+ Create New: "${cfg.displayName}"`,
                          },
                          ...pocketMappings
                            .filter((o) => o.key !== cfg.key && o.action === 'create' && !o.mergeTargetKey)
                            .map((o) => ({
                              value: `merge:${o.key}`,
                              label:
                                language === 'id'
                                  ? `Gabung ke Kantong Baru: "${o.displayName}"`
                                  : `Merge to New: "${o.displayName}"`,
                            })),
                          ...pockets.map((p) => ({
                            value: `id:${p.id}`,
                            label: `Kantong ${p.name}`,
                            badge: `Saldo: ${formatCurrency(p.balance)}`,
                          })),
                          {
                            value: 'none',
                            label: language === 'id' ? 'Tanpa Kantong (Manual)' : 'No Pocket (Manual)',
                          },
                        ];

                        return (
                          <div
                            key={cfg.key}
                            className="p-3 rounded-2xl bg-slate-50 dark:bg-[#111520] border border-slate-200/70 dark:border-[#232B40] space-y-2"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-slate-800 dark:text-white flex items-center space-x-1.5">
                                <Wallet className="w-3.5 h-3.5 text-[#635BFF]" />
                                <span>{cfg.displayName}</span>
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  cfg.action === 'existing'
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                    : cfg.action === 'create'
                                    ? 'bg-indigo-100 text-[#635BFF] dark:bg-[#635BFF]/20 dark:text-indigo-300'
                                    : 'bg-slate-200 text-slate-600 dark:bg-[#1C2233] dark:text-slate-300'
                                }`}
                              >
                                {cfg.action === 'existing'
                                  ? language === 'id'
                                    ? 'Cocok'
                                    : 'Matched'
                                  : cfg.mergeTargetKey
                                  ? language === 'id'
                                    ? 'Digabung'
                                    : 'Merged'
                                  : cfg.action === 'create'
                                  ? language === 'id'
                                    ? 'Baru'
                                    : 'New'
                                  : 'Manual'}
                              </span>
                            </div>

                            <CustomDropdown
                              value={dropdownValue}
                              onChange={(v) => handleMappingChange(cfg.key, v)}
                              options={dropdownOptions}
                            />

                            {isCreatingPrimary && adjustBalances && (
                              <div>
                                <label className="text-[10px] text-slate-500 dark:text-[#7B88A6] font-medium block mb-1">
                                  {language === 'id' ? 'Saldo Awal Kantong Baru (Rp)' : 'Initial Balance (Rp)'}
                                </label>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={cfg.initialBalance > 0 ? formatNumberInput(cfg.initialBalance) : ''}
                                  onChange={(e) => handleInitialBalanceChange(cfg.key, e.target.value)}
                                  placeholder="0"
                                  className="w-full bg-white dark:bg-[#181E2E] border border-slate-200 dark:border-[#273047] rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#635BFF]"
                                />
                              </div>
                            )}

                            {sim && !cfg.mergeTargetKey && (
                              <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] pt-0.5 text-slate-500 dark:text-[#7B88A6]">
                                <span>
                                  +{formatCurrency(sim.incoming)} / -{formatCurrency(sim.outgoing)}
                                </span>
                                <span
                                  className={`font-bold ${
                                    sim.estimatedEnding < 0
                                      ? 'text-red-600 dark:text-red-400'
                                      : 'text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  {language === 'id' ? 'Estimasi Akhir:' : 'Est. Ending:'}{' '}
                                  {sim.estimatedEnding < 0
                                    ? `-${formatCurrency(Math.abs(sim.estimatedEnding))}`
                                    : formatCurrency(sim.estimatedEnding)}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Sample Transactions Preview */}
                {validRows.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-[#7B88A6] block">
                      {language === 'id'
                        ? `Pratinjau Transaksi (${Math.min(validRows.length, 5)} dari ${validRows.length})`
                        : `Transaction Preview (${Math.min(validRows.length, 5)} of ${validRows.length})`}
                    </span>
                    <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                      {validRows.slice(0, 5).map((r) => {
                        const srcRef = resolveEffectivePocketRef(r.sourcePocketKey);
                        const dstRef = resolveEffectivePocketRef(r.destPocketKey);
                        const srcName = srcRef ? pocketBalanceSimulations.get(srcRef)?.name : r.rawSourcePocket;
                        const dstName = dstRef ? pocketBalanceSimulations.get(dstRef)?.name : r.rawDestPocket;
                        const pocketLabel =
                          r.kind === 'transfer'
                            ? `${srcName || '?'} → ${dstName || '?'}`
                            : r.kind === 'income'
                            ? dstName || 'Manual'
                            : srcName || 'Manual';

                        return (
                          <div
                            key={r.rowNumber}
                            className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-[#111520] text-xs"
                          >
                            <div className="min-w-0 pr-2">
                              <p className="font-semibold text-slate-800 dark:text-white truncate">{r.title}</p>
                              <p className="text-[10px] text-slate-500 dark:text-[#7B88A6] truncate">
                                {formatTxDate(r.date, language)} • {pocketLabel} • {r.rawCategory || r.category}
                              </p>
                            </div>
                            <span
                              className={`font-bold flex-shrink-0 ${
                                r.kind === 'transfer'
                                  ? 'text-slate-600 dark:text-slate-300 flex items-center space-x-1'
                                  : r.type === 'income'
                                  ? 'text-[#10B981]'
                                  : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {r.kind === 'transfer' && <ArrowRightLeft className="w-3 h-3 inline mr-1" />}
                              {r.kind === 'transfer'
                                ? formatCurrency(r.amount)
                                : r.type === 'income'
                                ? `+${formatCurrency(r.amount)}`
                                : `-${formatCurrency(r.amount)}`}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {adjustBalances && negativePockets.length > 0 && (
                  <div className="flex items-start space-x-2 text-[11px] text-amber-800 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/35 p-3 rounded-xl border border-amber-200/60 dark:border-amber-900/40">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>
                      {language === 'id'
                        ? `Beberapa kantong (${negativePockets.map((p) => p.name).join(', ')}) memiliki estimasi saldo akhir minus. Tambahkan Saldo Awal kantong di atas atau ubah ke mode Riwayat Saja.`
                        : `Some pockets (${negativePockets.map((p) => p.name).join(', ')}) have negative ending balances. Add Initial Balance above or switch to History Only.`}
                    </span>
                  </div>
                )}

                {error && (
                  <div className="flex items-start space-x-2 text-xs text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-950/40 p-3 rounded-xl border border-red-200/60 dark:border-red-900/40">
                    <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Actions */}
                <div className="flex space-x-2 pt-1">
                  <button
                    type="button"
                    disabled={importing}
                    onClick={handleClose}
                    className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#1C2233] dark:hover:bg-[#252E44] text-slate-700 dark:text-[#7B88A6] text-xs font-semibold cursor-pointer transition-colors"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="button"
                    disabled={importing || validRows.length === 0 || (adjustBalances && negativePockets.length > 0)}
                    onClick={handleExecuteImport}
                    className="flex-1 py-2.5 rounded-xl bg-[#635BFF] hover:bg-[#564EE6] disabled:opacity-50 text-white text-xs font-bold active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center space-x-2 shadow-sm"
                  >
                    {importing && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {importing
                        ? language === 'id'
                          ? 'Mengimpor...'
                          : 'Importing...'
                        : language === 'id'
                        ? `Impor ${validRows.length} Transaksi`
                        : `Import ${validRows.length} Transactions`}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: Success */}
            {step === 'success' && importSummary && (
              <div className="flex flex-col items-center text-center space-y-4 py-6">
                <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8 stroke-[2.2]" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-base font-bold text-slate-900 dark:text-white">
                    {language === 'id' ? 'Import Data Berhasil!' : 'Import Complete!'}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-[#7B88A6]">
                    {language === 'id'
                      ? `${importSummary.importedCount} transaksi berhasil ditambahkan${
                          importSummary.createdPocketsCount > 0
                            ? ` dan ${importSummary.createdPocketsCount} kantong baru berhasil dibuat`
                            : ''
                        }.`
                      : `${importSummary.importedCount} transactions imported${
                          importSummary.createdPocketsCount > 0
                            ? ` and ${importSummary.createdPocketsCount} new pockets created`
                            : ''
                        }.`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  className="w-full py-2.5 rounded-xl bg-[#635BFF] hover:bg-[#564EE6] text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  {language === 'id' ? 'Selesai' : 'Done'}
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
