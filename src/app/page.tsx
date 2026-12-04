'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useFinance } from '@/context/FinanceContext';
import { useLanguage } from '@/context/LanguageContext';
import { useSystemBackHandler } from '@/hooks/useSystemBackHandler';
import { ExitConfirmToast } from '@/components/common/ExitConfirmToast';
import { LoginView } from '@/components/auth/LoginView';
import { HomeView } from '@/components/views/HomeView';
import { AnalyticsView } from '@/components/views/AnalyticsView';
import { WalletView } from '@/components/views/WalletView';
import { SettingsView } from '@/components/views/SettingsView';
import { TransactionsView } from '@/components/views/TransactionsView';
import { BottomNav } from '@/components/navigation/BottomNav';
import { LockScreen } from '@/components/auth/LockScreen';
import { AddTransactionModal } from '@/components/modals/AddTransactionModal';
import { EditProfileModal } from '@/components/modals/EditProfileModal';
import { TransactionDetailModal } from '@/components/modals/TransactionDetailModal';
import { PaymentMethodsModal } from '@/components/modals/PaymentMethodsModal';
import { AccountSecurityModal } from '@/components/modals/AccountSecurityModal';
import { AddPocketModal } from '@/components/modals/AddPocketModal';
import { PocketDetailModal } from '@/components/modals/PocketDetailModal';
import { RecordActionSheet } from '@/components/modals/RecordActionSheet';
import { MovePocketFundsModal } from '@/components/modals/MovePocketFundsModal';
import { DebtManagementModal } from '@/components/modals/DebtManagementModal';
import { AssetManagementModal } from '@/components/modals/AssetManagementModal';
import { MonthlyBudgetModal } from '@/components/modals/MonthlyBudgetModal';
import { ResetDatabaseModal } from '@/components/modals/ResetDatabaseModal';
import { CustomizeCardModal } from '@/components/modals/CustomizeCardModal';
import { ImportDataModal } from '@/components/modals/ImportDataModal';

export default function App() {
  const { isLoggedIn, isAuthLoading } = useAuth();
  const {
    activeTab,
    setActiveTab,
    activeModal,
    setActiveModal,
    goBackTab,
    syncWarning,
    dismissSyncWarning,
    retrySync,
  } = useFinance();
  const { language } = useLanguage();
  const [mounted, setMounted] = useState(false);

  // System back button & gesture navigation handler
  const { showExitToast } = useSystemBackHandler({
    activeModal,
    closeModal: () => setActiveModal(null),
    activeTab,
    goBackTab,
    language,
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || isAuthLoading) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] dark:bg-[#0A0D15] flex flex-col items-center justify-center space-y-4 transition-colors duration-200">
        <div className="w-14 h-14 rounded-2xl bg-[#635BFF] flex items-center justify-center shadow-lg shadow-[#635BFF]/25 animate-pulse">
          <svg className="w-7 h-7 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
            <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
          </svg>
        </div>
        <div className="w-6 h-6 border-2 border-[#635BFF] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // If not authenticated, render Login Screen with fast smooth bottom-up reveal
  if (!isLoggedIn) {
    return (
      <AnimatePresence mode="wait">
        <motion.div
          key="login"
          initial={{ opacity: 0, y: 25 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -15 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          <LoginView />
        </motion.div>
      </AnimatePresence>
    );
  }

  // Snappy, fluid page transition variants (zero-latency instant feel)
  const pageVariants = {
    initial: { opacity: 0, y: 8 },
    animate: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.16,
        ease: [0.16, 1, 0.3, 1], // Ultra-responsive Apple/iOS native feel
      },
    },
    exit: {
      opacity: 0,
      pointerEvents: 'none' as const,
      transition: {
        duration: 0.08,
      },
    },
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9] dark:bg-[#0A0D15] text-slate-900 dark:text-white flex flex-col justify-between selection:bg-[#635BFF] selection:text-white transition-colors duration-200">
      {/* Main Direct Content Container with Snappy Slide-up Animation */}
      <main
        className={`w-full max-w-md mx-auto flex flex-col justify-start px-5 pt-4 sm:pt-5 ${
          activeTab === 'home' || activeTab === 'transactions' || activeTab === 'analytics' || activeTab === 'wallet'
            ? 'h-[100dvh] pb-[66px] overflow-hidden'
            : 'min-h-screen pb-28 overflow-x-hidden'
        }`}
      >
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
          className={
            activeTab === 'home' || activeTab === 'transactions' || activeTab === 'analytics' || activeTab === 'wallet'
              ? 'w-full h-full flex flex-col min-h-0'
              : 'w-full'
          }
        >
          {activeTab === 'home' && <HomeView />}
          {activeTab === 'analytics' && <AnalyticsView />}
          {activeTab === 'wallet' && <WalletView />}
          {activeTab === 'settings' && <SettingsView />}
          {activeTab === 'transactions' && <TransactionsView />}
        </motion.div>
      </main>

      {/* Direct Bottom Navigation Bar */}
      <div
        className="fixed bottom-0 inset-x-0 z-40 bg-white dark:bg-[#111520] border-t border-slate-200 dark:border-[#1C2233] transition-colors duration-200 before:absolute before:inset-x-0 before:top-full before:h-24 before:bg-white dark:before:bg-[#111520]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="max-w-md mx-auto pb-1">
          <BottomNav currentTab={activeTab} onSelectTab={setActiveTab} />
        </div>
      </div>

      {/* Fast, Snappy Gel Popups */}
      <AddTransactionModal />
      <EditProfileModal />
      <TransactionDetailModal />
      <PaymentMethodsModal />
      <AccountSecurityModal />
      <AddPocketModal />
      <PocketDetailModal />
      <RecordActionSheet />
      <MovePocketFundsModal />
      <DebtManagementModal />
      <AssetManagementModal />
      <MonthlyBudgetModal />
      <ResetDatabaseModal />
      <CustomizeCardModal />
      <ImportDataModal />

      {/* Security Overlay / mPIN Lock Screen */}
      <LockScreen />

      {/* System Back Double-Tap Exit Toast */}
      <ExitConfirmToast show={showExitToast} language={language} />

      {/* Global Supabase Sync Warning Banner */}
      <AnimatePresence>
        {syncWarning && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-[120] w-[calc(100%-2rem)] max-w-md rounded-2xl bg-amber-50 dark:bg-amber-950/95 border border-amber-300 dark:border-amber-700/70 shadow-xl px-3.5 py-2.5 flex items-start gap-2.5 backdrop-blur-md"
          >
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-semibold text-amber-900 dark:text-amber-100 leading-snug">
                {syncWarning}
              </p>
              <button
                type="button"
                onClick={retrySync}
                className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                {language === 'id' ? 'Sinkronkan Ulang' : 'Re-sync Now'}
              </button>
            </div>
            <button
              type="button"
              onClick={dismissSyncWarning}
              aria-label={language === 'id' ? 'Tutup peringatan' : 'Dismiss warning'}
              className="w-6 h-6 rounded-lg flex items-center justify-center text-amber-700/70 dark:text-amber-300/70 hover:bg-amber-200/50 dark:hover:bg-amber-800/40 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
