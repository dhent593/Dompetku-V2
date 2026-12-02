'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';

export type Language = 'id' | 'en';

const translations = {
  id: {
    // Nav
    nav_home: 'Beranda',
    nav_analytics: 'Analisis',
    nav_wallet: 'Dompet',
    nav_settings: 'Pengaturan',

    // Home
    welcome_back: 'Selamat datang kembali',
    total_balance_available: 'Total Saldo Tersedia',
    monthly_income: 'Pemasukan Bulan Ini',
    monthly_expense: 'Pengeluaran Bulan Ini',
    transfer: 'Transfer',
    scan_qr: 'Pindai QR',
    my_pockets: 'Kantong Saya',
    add_pocket_btn: '+ Tambah',
    pocket_target_label: 'Target',
    create_pocket_title: 'Tambah Kantong Baru',
    pocket_name_label: 'Nama Kantong',
    pocket_target_input: 'Target Saldo (Rp)',
    pocket_initial_deposit: 'Setoran Awal (Opsional)',
    pocket_color_label: 'Warna Aksen Kantong',
    custom_color: 'Warna Kustom',
    pocket_icon_label: 'Ikon Kantong',
    save_pocket_btn: 'Simpan Kantong',
    pocket_details_title: 'Detail Kantong',
    collected_label: 'Terkumpul',
    top_up_pocket: 'Alokasi Saldo',
    withdraw_pocket: 'Tarik ke Saldo Utama',
    move_funds_pocket: 'Pindah Dana',
    move_funds_title: 'Pindah Dana Antar Kantong',
    dest_pocket_label: 'Pilih Kantong Tujuan',
    no_other_pockets: 'Tidak ada kantong tujuan lain. Silakan buat kantong baru terlebih dahulu.',
    confirm_move_funds: 'Konfirmasi Pindah Dana',
    move_funds_success: 'Berhasil memindahkan dana!',
    insufficient_pocket_balance: 'Saldo kantong tidak mencukupi',
    all_balance: 'Semua',
    edit_pocket: 'Ubah Kantong',
    delete_pocket: 'Hapus Kantong',
    delete_pocket_confirm_title: 'Hapus kantong ini?',
    delete_pocket_confirm_desc: 'Seluruh sisa saldo di kantong ini akan otomatis dikembalikan ke Saldo Utama Anda.',
    enter_pocket_amount: 'Masukkan Nominal (Rp)',
    confirm_allocation: 'Konfirmasi Alokasi',
    confirm_withdraw_pocket: 'Konfirmasi Penarikan',
    pocket_updated: 'Kantong Berhasil Diperbarui!',
    no_pockets: 'Belum ada kantong. Buat kantong pertama Anda!',
    transactions: 'Transaksi',
    see_all: 'Lihat semua',
    today: 'HARI INI',
    yesterday: 'KEMARIN',
    earlier_this_week: 'AWAL MINGGU INI',
    older: 'TERDAHULU',

    // Analytics
    total_balance: 'Total Saldo',
    withdraw: 'Tarik Dana',
    expenses: 'Pengeluaran',
    savings: 'Tabungan',
    history: 'Riwayat Kategori',
    monthly: 'Bulanan',
    weekly: 'Mingguan',
    yearly: 'Tahunan',
    travel: 'Perjalanan',
    investment: 'Investasi',
    food: 'Makanan',
    shopping: 'Belanja',
    bill: 'Tagihan',
    salary: 'Gaji',

    // Wallet
    unlock_fingerprint: 'Buka dengan sidik jari',
    or: 'atau',
    enter_mpin: 'Masukkan 4 Digit Login mPIN',
    tap_fingerprint: 'Sentuh sidik jari untuk masuk cepat',
    not_you: 'Bukan Anda?',
    forgot_pin: 'Lupa PIN?',
    products: 'Layanan & Produk',
    tap_to_pay: 'Bayar Instan',
    credit_cards: 'Kartu Kredit',
    mobile_banking: 'Mobile Banking',
    loans: 'Pinjaman',
    fund_transfer: 'Transfer Dana',
    demo_pin_hint: 'PIN Demo: 1234',
    clear: 'Hapus',

    // Settings
    settings_title: 'Pengaturan',
    account_security: 'Keamanan Akun',
    light_dark_mode: 'Mode Terang / Gelap',
    language_setting: 'Bahasa / Language',
    payment_methods: 'Metode Pembayaran',
    help_support: 'Bantuan & Dukungan',
    import_data: 'Import Data Excel',
    import_data_desc: 'Impor riwayat pemasukan, pengeluaran & saldo kantong',
    reset_database: 'Reset Database',
    reset_database_desc: 'Hapus seluruh data keuangan & mulai dari awal',
    log_out: 'Keluar Akun',
    logout_confirm_title: 'Apakah Anda yakin ingin keluar?',
    logout_confirm_desc: 'Anda perlu masuk kembali atau menggunakan mPIN untuk mengakses MyPocket.',
    yes_logout: 'Ya, Keluar',
    cancel: 'Batal',

    // Transactions list
    tx_title: 'Daftar Transaksi',
    search_tx: 'Cari transaksi...',
    add_custom_tx: 'Tambah Catatan Transaksi',
    no_tx_found: 'Tidak ada transaksi yang cocok.',
    filter_all: 'Semua',
    filter_week: 'Minggu Ini',
    filter_month: 'Bulan Ini',
    filter_year: 'Tahun Ini',
    filter_label: 'Filter Periode',

    // Modals
    transfer_title: 'Transfer Saldo',
    recipient_label: 'Nama atau Rekening Penerima',
    amount_label: 'Nominal (Rp)',
    available_label: 'Tersedia',
    note_label: 'Catatan (Opsional)',
    confirm_transfer: 'Konfirmasi Transfer',
    transfer_success: 'Transfer Berhasil!',

    withdraw_title: 'Tarik Dana',
    dest_account: 'Rekening Tujuan',
    confirm_withdraw: 'Konfirmasi Penarikan',
    withdraw_success: 'Penarikan Berhasil Diproses!',

    scan_title: 'Pindai Kode QR',
    scan_subtitle: 'Arahkan kamera ke kode QR merchant',
    simulate_scan: 'Simulasikan Pembayaran QR (Rp8.500)',

    new_record: 'Catatan Baru',
    record_action_title: 'Catat Transaksi Baru',
    record_action_subtitle: 'Pilih jenis catatan keuangan Anda',
    record_income_title: 'Pemasukan',
    record_income_desc: 'Catat gaji, keuntungan, atau uang masuk',
    record_expense_title: 'Pengeluaran',
    record_expense_desc: 'Catat belanja, tagihan, atau kebutuhan',
    record_move_title: 'Pindah Dana',
    record_move_desc: 'Pindahkan saldo dari kantong A ke kantong B',
    source_pocket_label: 'Kantong Asal (A)',
    dest_pocket_label_modal: 'Kantong Tujuan (B)',
    from_pocket: 'Dari Kantong',
    to_pocket: 'Ke Kantong',
    transfer_amount: 'Nominal Transfer',
    notes_optional: 'Keterangan (Opsional)',
    transfer_date: 'Tanggal Transaksi',
    select_source_pocket: 'Pilih Kantong Asal',
    select_dest_pocket: 'Pilih Kantong Tujuan',
    select_category: 'Pilih Kategori',
    min_two_pockets: 'Dibutuhkan minimal 2 kantong untuk memindahkan dana.',
    expense_type: 'Pengeluaran (-)',
    income_type: 'Pemasukan (+)',
    title_label: 'Judul Transaksi',
    category_label: 'Kategori',
    save_tx: 'Simpan Transaksi',
    save_data: 'Simpan Data',

    edit_tx: 'Edit Transaksi',
    tx_details: 'Rincian Transaksi',
    date_time: 'Tanggal & Waktu',
    card_used: 'Kartu Digunakan',
    delete_tx: 'Hapus Transaksi',
    delete_confirm_title: 'Hapus transaksi ini?',
    delete_confirm_desc: 'Saldo Anda akan otomatis disesuaikan.',
    yes_delete: 'Ya, Hapus',
    save_changes: 'Simpan Perubahan',

    edit_profile: 'Ubah Profil',
    display_name: 'Nama Tampilan',
    email_label: 'Alamat Email',
    profile_updated: 'Profil Berhasil Diperbarui!',
    numeric_keypad: 'Papan Tombol Numerik',
    hide: 'Sembunyikan',
    other: 'Lainnya',
    transfer_amount_sent: 'Telah ditransfer',
    to_recipient: 'ke',
    withdrawal_to: 'dikirim ke',
    qr_paid_to: 'Berhasil membayar',

    saved_cards: 'Kartu Tersimpan',
    add_card: 'Tambah Kartu',
    card_number: 'Nomor Kartu',
    card_holder: 'Nama Pemilik Kartu',
    expiry: 'Masa Berlaku',
    card_brand: 'Tipe Kartu',
    set_default: 'Jadikan Utama',
    primary_badge: 'Utama',

    change_mpin: 'Ubah 4-Digit Login mPIN',
    current_mpin: 'mPIN Saat Ini',
    new_mpin: 'mPIN Baru',
    confirm_mpin: 'Konfirmasi mPIN',
    biometric_unlock: 'Buka Kunci Biometrik',
    biometric_desc: 'Akses cepat dengan sidik jari',
    update_mpin_btn: 'Perbarui mPIN',

    // Login
    welcome_sub: 'Pencatatan keuangan modern & aman',
    email_login_tab: 'Masuk',
    register_tab: 'Daftar Baru',
    mpin_login_tab: 'mPIN / Biometrik',
    password_label: 'Kata Sandi',
    repeat_password_label: 'Ulangi Kata Sandi',
    repeat_password_placeholder: 'Ketik ulang kata sandi',
    password_mismatch: 'Kata sandi dan konfirmasi kata sandi tidak cocok.',
    sign_in_btn: 'Masuk ke MyPocket',
    instant_demo: 'Akses Demo Instan (Smith)',
    dont_have_account: 'Belum punya akun?',
    create_account: 'Daftar Baru',
    full_name: 'Nama Lengkap',
    complete_reg: 'Daftar Akun Baru',
    already_registered: 'Sudah punya akun?',
  },
  en: {
    // Nav
    nav_home: 'Home',
    nav_analytics: 'Analytics',
    nav_wallet: 'Wallet',
    nav_settings: 'Settings',

    // Home
    welcome_back: 'Welcome back',
    total_balance_available: 'Total Available Balance',
    monthly_income: 'Monthly Income',
    monthly_expense: 'Monthly Expenses',
    transfer: 'Transfer',
    scan_qr: 'Scan QR',
    my_pockets: 'My Pockets',
    add_pocket_btn: '+ Add',
    pocket_target_label: 'Goal',
    create_pocket_title: 'Add New Pocket',
    pocket_name_label: 'Pocket Name',
    pocket_target_input: 'Target Amount (Rp)',
    pocket_initial_deposit: 'Initial Deposit (Optional)',
    pocket_color_label: 'Pocket Accent Color',
    custom_color: 'Custom Color',
    pocket_icon_label: 'Pocket Icon',
    save_pocket_btn: 'Save Pocket',
    pocket_details_title: 'Pocket Details',
    collected_label: 'Collected',
    top_up_pocket: 'Top Up Pocket',
    withdraw_pocket: 'Withdraw to Main Balance',
    move_funds_pocket: 'Transfer Funds',
    move_funds_title: 'Transfer Between Pockets',
    dest_pocket_label: 'Select Destination Pocket',
    no_other_pockets: 'No other pockets available. Please create another pocket first.',
    confirm_move_funds: 'Confirm Transfer',
    move_funds_success: 'Funds transferred successfully!',
    insufficient_pocket_balance: 'Insufficient pocket balance',
    all_balance: 'All',
    edit_pocket: 'Edit Pocket',
    delete_pocket: 'Delete Pocket',
    delete_pocket_confirm_title: 'Delete this pocket?',
    delete_pocket_confirm_desc: 'All remaining balance in this pocket will automatically return to your Main Balance.',
    enter_pocket_amount: 'Enter Amount (Rp)',
    confirm_allocation: 'Confirm Allocation',
    confirm_withdraw_pocket: 'Confirm Withdrawal',
    pocket_updated: 'Pocket Updated Successfully!',
    no_pockets: 'No pockets yet. Create your first pocket!',
    transactions: 'Transactions',
    see_all: 'See all',
    today: 'TODAY',
    yesterday: 'YESTERDAY',
    earlier_this_week: 'EARLIER THIS WEEK',
    older: 'OLDER',

    // Analytics
    total_balance: 'Total Balance',
    withdraw: 'Withdraw',
    expenses: 'Expenses',
    savings: 'Savings',
    history: 'History',
    monthly: 'Monthly',
    weekly: 'Weekly',
    yearly: 'Yearly',
    travel: 'Travel',
    investment: 'Investment',
    food: 'Food',
    shopping: 'Shopping',
    bill: 'Bill',
    salary: 'Salary',

    // Wallet
    unlock_fingerprint: 'Unlock with fingerprint',
    or: 'or',
    enter_mpin: 'Enter 4 Digit Login mPIN',
    tap_fingerprint: 'Tap fingerprint to quick login',
    not_you: 'Not you?',
    forgot_pin: 'Forgot PIN?',
    products: 'Products',
    tap_to_pay: 'Tap to pay',
    credit_cards: 'Credit cards',
    mobile_banking: 'Mobile banking',
    loans: 'Loans',
    fund_transfer: 'Fund transfer',
    demo_pin_hint: 'Demo PIN: 1234',
    clear: 'Clear',

    // Settings
    settings_title: 'Settings',
    account_security: 'Account Security',
    light_dark_mode: 'Light / Dark Mode',
    language_setting: 'Language / Bahasa',
    payment_methods: 'Payment Methods',
    help_support: 'Help & Support',
    import_data: 'Import Excel Data',
    import_data_desc: 'Import income, expense & pocket balances',
    reset_database: 'Reset Database',
    reset_database_desc: 'Wipe all financial data & start fresh',
    log_out: 'Log Out',
    logout_confirm_title: 'Are you sure you want to log out?',
    logout_confirm_desc: 'You will need to sign in or enter your mPIN to access MyPocket again.',
    yes_logout: 'Yes, Log Out',
    cancel: 'Cancel',

    // Transactions list
    tx_title: 'Transactions',
    search_tx: 'Search transactions...',
    add_custom_tx: 'Add Custom Transaction',
    no_tx_found: 'No transactions found matching your criteria.',
    filter_all: 'All',
    filter_week: 'This Week',
    filter_month: 'This Month',
    filter_year: 'This Year',
    filter_label: 'Time Period',

    // Modals
    transfer_title: 'Transfer Money',
    recipient_label: 'Recipient Name or Account',
    amount_label: 'Amount (Rp)',
    available_label: 'Avail',
    note_label: 'Note (Optional)',
    confirm_transfer: 'Confirm Transfer',
    transfer_success: 'Transfer Successful!',

    withdraw_title: 'Withdraw Funds',
    dest_account: 'Destination Account',
    confirm_withdraw: 'Confirm Withdrawal',
    withdraw_success: 'Withdrawal Processed!',

    scan_title: 'Scan QR Code',
    scan_subtitle: 'Align the QR code within the viewfinder frame',
    simulate_scan: 'Simulate Scan Payment (Rp8.500)',

    new_record: 'New Record',
    record_action_title: 'New Financial Record',
    record_action_subtitle: 'Choose transaction type to record',
    record_income_title: 'Income',
    record_income_desc: 'Record salary, profits, or incoming funds',
    record_expense_title: 'Expense',
    record_expense_desc: 'Record shopping, bills, or daily spending',
    record_move_title: 'Transfer Funds',
    record_move_desc: 'Move balance from Pocket A to Pocket B',
    source_pocket_label: 'Source Pocket (A)',
    dest_pocket_label_modal: 'Destination Pocket (B)',
    from_pocket: 'From Pocket',
    to_pocket: 'To Pocket',
    transfer_amount: 'Transfer Amount',
    notes_optional: 'Notes (Optional)',
    transfer_date: 'Transaction Date',
    select_source_pocket: 'Select Source Pocket',
    select_dest_pocket: 'Select Destination Pocket',
    select_category: 'Select Category',
    min_two_pockets: 'At least 2 pockets are required to transfer funds.',
    expense_type: 'Expense (-)',
    income_type: 'Income (+)',
    title_label: 'Title',
    category_label: 'Category',
    save_tx: 'Save Transaction',
    save_data: 'Save Data',

    edit_tx: 'Edit Transaction',
    tx_details: 'Transaction Details',
    date_time: 'Date & Time',
    card_used: 'Card Used',
    delete_tx: 'Delete',
    delete_confirm_title: 'Delete this transaction?',
    delete_confirm_desc: 'Your balance will automatically adjust accordingly.',
    yes_delete: 'Yes, Delete',
    save_changes: 'Save Changes',

    edit_profile: 'Edit Profile',
    display_name: 'Display Name',
    email_label: 'Email Address',
    profile_updated: 'Profile Updated Successfully!',
    numeric_keypad: 'Numeric Keypad',
    hide: 'Hide',
    other: 'Other',
    transfer_amount_sent: 'Transferred',
    to_recipient: 'to',
    withdrawal_to: 'sent to',
    qr_paid_to: 'Paid',

    saved_cards: 'Saved Cards',
    add_card: 'Add Card',
    card_number: 'Card Number',
    card_holder: 'Cardholder Name',
    expiry: 'Expiry (MM/YY)',
    card_brand: 'Card Brand',
    set_default: 'Set Default',
    primary_badge: 'Primary',

    change_mpin: 'Change 4-Digit Login mPIN',
    current_mpin: 'Current mPIN',
    new_mpin: 'New PIN',
    confirm_mpin: 'Confirm PIN',
    biometric_unlock: 'Biometric Unlock',
    biometric_desc: 'Quick access with fingerprint',
    update_mpin_btn: 'Update mPIN',

    // Login
    welcome_sub: 'Smart, clean personal finance management',
    email_login_tab: 'Sign In',
    register_tab: 'Sign Up',
    mpin_login_tab: 'mPIN / Biometric',
    password_label: 'Password',
    repeat_password_label: 'Repeat Password',
    repeat_password_placeholder: 'Re-type your password',
    password_mismatch: 'Passwords do not match.',
    sign_in_btn: 'Sign In',
    instant_demo: 'Instant Demo Access (Smith)',
    dont_have_account: "Don't have an account?",
    create_account: 'Sign Up',
    full_name: 'Full Name',
    complete_reg: 'Create New Account',
    already_registered: 'Already have an account?',
  },
};

export type TranslationKey = keyof typeof translations.id;

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('id');

  useEffect(() => {
    try {
      const stored = localStorage.getItem('mypocket_lang_v1') as Language | null;
      if (stored === 'id' || stored === 'en') {
        setLanguageState(stored);
      }
    } catch {
      // fallback
    }
  }, []);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem('mypocket_lang_v1', lang);
    } catch {
      // fallback
    }
  };

  const toggleLanguage = () => {
    setLanguage(language === 'id' ? 'en' : 'id');
  };

  const t = (key: TranslationKey): string => {
    return translations[language][key] || translations.id[key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, toggleLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}
