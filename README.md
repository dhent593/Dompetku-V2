# 💳 MyPocket - Smart Personal Finance Web Application

<p align="center">
  <img src="https://images.unsplash.com/photo-1559526324-4b87b5e36e44?w=1200&auto=format&fit=crop&q=80" alt="MyPocket Banner" width="100%" style="border-radius: 16px; max-height: 280px; object-fit: cover;" />
</p>

<p align="center">
  <b>Aplikasi Manajemen Keuangan Pribadi Next-Generation dengan Desain Mewah, Keamanan mPIN & Biometrik, Multi-Kantong Keuangan, dan Terintegrasi Penuh dengan Database Supabase (PostgreSQL).</b>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-14_App_Router-black?style=for-the-badge&logo=next.js" alt="Next.js 14" />
  <img src="https://img.shields.io/badge/TypeScript-5.4-blue?style=for-the-badge&logo=typescript" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-3.4-38B2AC?style=for-the-badge&logo=tailwind-css" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?style=for-the-badge&logo=supabase" alt="Supabase" />
  <img src="https://img.shields.io/badge/Framer_Motion-11-purple?style=for-the-badge&logo=framer" alt="Framer Motion" />
</p>

---

## 📑 Daftar Isi
1. [Fitur Unggulan](#-fitur-unggulan)
2. [Arsitektur & Tech Stack](#%EF%B8%8F-arsitektur--tech-stack)
3. [Panduan Integrasi Supabase](#-panduan-integrasi-supabase-lengkap)
   - [Langkah 1: Buat Project Baru di Supabase](#langkah-1-buat-project-baru-di-supabase)
   - [Langkah 2: Ambil API URL & Anon Key](#langkah-2-ambil-api-url--anon-key)
   - [Langkah 3: Konfigurasi File .env.local](#langkah-3-konfigurasi-file-envlocal)
   - [Langkah 4: Eksekusi Skema Database di SQL Editor](#langkah-4-eksekusi-skema-database-di-sql-editor)
   - [Langkah 5: Verifikasi RLS & Auto-Provisioning User](#langkah-5-verifikasi-rls--auto-provisioning-user)
4. [Skema Database (ERD & Tabel)](#%EF%B8%8F-skema-database-erd--tabel)
5. [Cara Menjalankan Secara Lokal (Local Development)](#-cara-menjalankan-secara-lokal-local-development)
6. [Struktur Direktori Project](#-struktur-direktori-project)
7. [Panduan Deployment ke Vercel](#-panduan-deployment-ke-vercel)

---

## ✨ Fitur Unggulan

### 1. 🏠 Home Dashboard
- **Kartu Saldo Dinamis**: Visual kartu violet modern dengan status saldo terkini dan *quick actions* (Transfer & Scan QR).
- **Carousel Kelola Kantong**: Visualisasi persentase pencapaian saldo per kantong tabungan/kebutuhan.
- **Daftar Transaksi Terbaru**: Pengelompokan cerdas (*TODAY*, *YESTERDAY*) dengan ikon kategori dan nominal berwarna.

### 2. 💼 Dompet & Keuangan (Financial Hub)
- 🗂️ **Kelola Kantong (Pockets)**:
  - Pemisahan pos keuangan (misal: Mandiri Utama, Dana Darurat, Tabungan Liburan).
  - Alokasi target dana dan progress bar persentase pencapaian.
  - Fitur **Pindah Dana (Transfer Antar Kantong)** yang otomatis memperbarui saldo kedua kantong secara instan.
- 🧾 **Catatan Hutang & Pinjaman (Debts & Loans)**:
  - Pelacakan pinjaman aktif, tanggal jatuh tempo, tenor tetap maupun **fleksibel (tanpa batas jumlah cicilan)**, serta accordion riwayat pembayaran cicilan.
  - Fitur **Bayar / Cicil Hutang**: Memotong saldo langsung dari salah satu kantong keuangan (atau pembayaran manual/tunai) dan mencatat transaksi serta riwayat cicilan secara otomatis.
- 📈 **Portofolio Aset & Investasi**:
  - Inventarisasi aset properti, kendaraan, logam mulia/emas, saham, obligasi, dan reksadana.
  - Perhitungan otomatis nilai perolehan vs nilai pasar saat ini serta estimasi keuntungan (*gain*).
- 🎯 **Budget Bulanan (Monthly Budgets)**:
  - Batasan belanja per kategori pengeluaran (Shopping, Bill, Food, Entertainment, dll.).
  - Indikator bar pemakaian dengan peringatan jika mendekati batas.
- 💳 **Nomor Rekening & Kartu Bank**:
  - Manajemen multi-rekening bank (BCA, Mandiri, BRI, Bank Jago, dll.).
  - Tombol **1-Klik Salin Nomor Rekening** dengan feedback visual *toast*.
- ✨ **Daftar Barang Impian (Wishlist)**:
  - Pencatatan target pembelian barang idaman dengan target tanggal dan skala prioritas.
  - Tombol **Tandai Sudah Dibeli** & **Batalkan Tercapai** dengan konfirmasi toast.
- 📝 **Catatan Keuangan**:
  - Buku saku untuk mencatat strategi investasi, pengingat pajak, atau memo penting dengan fitur *Pin*.

### 3. 📊 Analisis & Statistik Keuangan
- Grafik garis spline interaktif pengeluaran vs pemasukan.
- Breakdown proporsi pengeluaran berdasarkan kategori transaksi.
- Filter periode waktu fleksibel (Bulanan, Mingguan, Tahunan).

### 4. 🔐 Keamanan, BFF API Proxy, & Autentikasi
- **Backend-for-Frontend (BFF) Proxy**: Seluruh komunikasi ke Supabase berjalan melalui Next.js API Route Handlers (`/api/auth/*`, `/api/finance/*`, `/api/security/*`) dengan cookie sesi `HttpOnly`, sehingga URL dan *API key* Supabase tidak pernah terekspos ke frontend/browser.
- **4-Digit mPIN (Server-Side HMAC-SHA256)**: Verifikasi dan penyimpanan mPIN di-hash secara kriptografis di sisi server (tidak pernah disimpan sebagai plaintext di browser atau `localStorage`).
- **Biometrik WebAuthn**: Dukungan autentikasi sidik jari / Face ID perangkat berbasis standar WebAuthn (*platform authenticator*) dengan fallback aman ke mPIN.
- **Auto-Lock & Session Cleanup**: Perlindungan otomatis saat aplikasi dibuka serta pembersihan menyeluruh cache sesi saat keluar akun.

### 5. 🌓 Desain Dual-Theme & Borderless
- **Mode Gelap (Dark Mode)**: Nuansa *matte dark fintech* berkelas (`#0A0D15`, `#141824`).
- **Mode Terang (Light Mode)**: Latar kanvas netral `#F1F5F9` dipadukan dengan multi-layer shadow perimeter `0 0 0 1px rgba(15, 23, 42, 0.05)`, mencegah kartu dan tombol putih menyatu dengan background.
- **Borderless Aesthetic**: Desain tanpa garis tepi kasar (*no harsh borders*) dengan sudut membulat modern (`rounded-[20px]`, `rounded-[24px]`).

---

## 🛠️ Arsitektur & Tech Stack

| Komponen | Teknologi | Keterangan |
| :--- | :--- | :--- |
| **Framework** | Next.js 14 (App Router) | Server Route Handlers (BFF Proxy), Client Components, Fast Refresh |
| **Language** | TypeScript (Strict Mode) | Type-safety penuh pada seluruh model data dan state |
| **Styling** | Tailwind CSS 3.4 | Utility-first CSS dengan custom fintech design system |
| **Database & Auth** | Supabase (PostgreSQL) | Managed relational database dengan Row Level Security (RLS) & Trigger atomik |
| **Server Client** | `@supabase/supabase-js` (Server-Only) | SDK Supabase berjalan eksklusif di server API routes via `HttpOnly` cookies |
| **Animations** | Framer Motion 11 | Transisi halaman mulus, gesture spring, modal dialog |
| **Icons** | Lucide React | Koleksi ikon SVG modern dan konsisten |

---

## 🚀 Panduan Integrasi Supabase Lengkap

Aplikasi MyPocket telah dilengkapi dengan skema database SQL siap pakai dan service client terstruktur di folder [`supabase/schema.sql`](supabase/schema.sql) dan [`src/lib/supabaseService.ts`](src/lib/supabaseService.ts).

Ikuti 5 langkah mudah berikut untuk menghubungkannya:

### Langkah 1: Buat Project Baru di Supabase
1. Buka browser dan login ke [supabase.com](https://supabase.com).
2. Klik tombol **"New Project"**.
3. Pilih **Organization** Anda, masukkan nama project (misal: `mypocket-db`), dan buat password database yang kuat.
4. Pilih region server terdekat (misal: *Singapore* untuk pengguna di Indonesia).
5. Klik **"Create new project"** dan tunggu 1-2 menit hingga proses *provisioning* selesai.

---

### Langkah 2: Ambil API URL & Anon Key
1. Masuk ke dashboard project Anda di Supabase.
2. Pada menu sidebar kiri, klik **Project Settings** (ikon gear ⚙️) > **API**.
3. Salin dua informasi berikut:
   - **Project URL**: Format `https://xxxxxxxxxxxxxxxxxxxx.supabase.co`
   - **Project API Keys (`anon` / `public`)**: Format token JWT panjang diawali `eyJhbGciOi...`

---

### Langkah 3: Konfigurasi File `.env.local`
Di root folder project `MyPocket`, duplikasi file [`.env.example`](.env.example) menjadi `.env.local`:

```bash
cp .env.example .env.local
```

Lalu buka file `.env.local` dan tempelkan kredensial dari Langkah 2 (**tanpa** prefix `NEXT_PUBLIC_` agar tetap aman di sisi server):

```env
SUPABASE_URL=https://xxxxxxxxxxxxxxxxxxxx.supabase.co
SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
PIN_PEPPER=ganti-dengan-string-acak-minimal-32-karakter
```

---

### Langkah 4: Eksekusi Skema Database di SQL Editor
1. Pada menu sidebar Supabase, buka menu **SQL Editor**.
2. Klik tombol **"New query"**.
3. Untuk database baru, buka file [`supabase/schema.sql`](supabase/schema.sql), salin seluruh kodenya, lalu tempelkan ke SQL Editor Supabase. *(Jika Anda sudah menjalankan versi skema sebelumnya, cukup jalankan migrasi tambahan di [`supabase/migrations/20261202_fix_triggers_and_security.sql`](supabase/migrations/20261202_fix_triggers_and_security.sql))*.
4. Klik tombol **"Run"** (atau tekan `Ctrl + Enter`).
5. Supabase akan secara otomatis membuat / memperbarui:
   - 10 Tabel Relasional (`profiles`, `pockets`, `payment_cards`, `transactions`, `debts`, `debt_payments`, `assets`, `category_budgets`, `notes`, `wishlists`).
   - Indeks B-Tree untuk query berkecepatan tinggi.
   - Kebijakan keamanan **Row Level Security (RLS)** pada setiap tabel.
   - Trigger otomatis `handle_new_user()` untuk inisialisasi profil pengguna baru, serta `sync_pocket_balance_on_transaction()` untuk sinkronisasi saldo kantong secara atomik (termasuk transfer dua arah).
   - Trigger auto-update timestamp `updated_at`.

---

### Langkah 5: Verifikasi RLS & Auto-Provisioning User
1. Masuk ke menu **Table Editor** di Supabase untuk melihat tabel-tabel yang telah dibuat.
2. Pastikan tanda **RLS Enabled** aktif (berwarna hijau) di seluruh tabel.
3. Konfigurasi Auth di menu **Authentication** > **Providers**:
   - Anda dapat mengaktifkan **Email/Password** atau menguji dengan Magic Link.
4. Setiap kali akun pengguna baru terdaftar di Supabase Auth, trigger `on_auth_user_created` akan otomatis mengisikan tabel `profiles` dan menyiapkan kantong keuangan dasar.

---

## 🗄️ Skema Database (ERD & Tabel)

Diagram relasi antar tabel dalam database Supabase MyPocket:

```mermaid
erDiagram
    auth_users ||--|| profiles : "has profile"
    auth_users ||--o{ pockets : "owns"
    auth_users ||--o{ payment_cards : "owns"
    auth_users ||--o{ transactions : "logs"
    auth_users ||--o{ debts : "has"
    auth_users ||--o{ debt_payments : "makes"
    auth_users ||--o{ assets : "owns"
    auth_users ||--o{ category_budgets : "sets"
    auth_users ||--o{ notes : "writes"
    auth_users ||--o{ wishlists : "dreams"

    debts ||--o{ debt_payments : "tracks installments"
    pockets ||--o{ transactions : "allocates"
    pockets ||--o{ wishlists : "linked savings"
    pockets ||--o{ debt_payments : "funded from"

    profiles {
        uuid id PK
        text name
        text email
        numeric balance
        numeric total_balance
        text mpin_hash
        boolean biometric_enabled
        timestamptz created_at
    }

    pockets {
        uuid id PK
        uuid user_id FK
        text name
        numeric balance
        numeric target_amount
        text color
        text icon_name
    }

    transactions {
        uuid id PK
        uuid user_id FK
        uuid pocket_id FK
        text title
        text category
        numeric amount
        text type
        date date
    }

    debts {
        uuid id PK
        uuid user_id FK
        text title
        text lender
        numeric total_amount
        numeric remaining_amount
        date due_date
        text status
    }

    debt_payments {
        uuid id PK
        uuid debt_id FK
        uuid user_id FK
        numeric amount
        date date
        uuid pocket_id FK
    }

    assets {
        uuid id PK
        uuid user_id FK
        text name
        text category
        numeric current_value
        numeric purchase_price
        date purchase_date
    }

    category_budgets {
        uuid id PK
        uuid user_id FK
        text category
        numeric monthly_limit
    }

    notes {
        uuid id PK
        uuid user_id FK
        text title
        text content
        date date
        boolean is_pinned
    }

    wishlists {
        uuid id PK
        uuid user_id FK
        uuid pocket_id FK
        text title
        numeric estimated_price
        numeric saved_amount
        text status
        text priority
    }
```

### Rincian Tabel Database
| Nama Tabel | Deskripsi | Proteksi RLS |
| :--- | :--- | :--- |
| `public.profiles` | Menyimpan profil pengguna, total saldo gabungan, status biometrik, dan mPIN. | `auth.uid() = id` |
| `public.pockets` | Pos-pos kantong dana (Mandiri, BRI, ShoppePay, dll.) beserta target pencapaian. | `auth.uid() = user_id` |
| `public.payment_cards` | Nomor rekening bank dan kartu pembayaran dengan status rekening utama. | `auth.uid() = user_id` |
| `public.transactions` | Transaksi pemasukan (*income*) dan pengeluaran (*expense*) terhubung ke kantong. | `auth.uid() = user_id` |
| `public.debts` | Daftar hutang/pinjaman dengan sisa hutang, tenor cicilan, dan status lunas. | `auth.uid() = user_id` |
| `public.debt_payments` | Riwayat pembayaran cicilan hutang yang terhubung ke pemotongan saldo kantong. | `auth.uid() = user_id` |
| `public.assets` | Portofolio aset properti, kendaraan, logam mulia, saham, dan reksadana. | `auth.uid() = user_id` |
| `public.category_budgets` | Batas anggaran belanja bulanan per kategori. | `auth.uid() = user_id` |
| `public.notes` | Catatan keuangan, pengingat, dan strategi keuangan pribadi. | `auth.uid() = user_id` |
| `public.wishlists` | Daftar barang impian (*wishlist*), estimasi harga, dan status pembelian. | `auth.uid() = user_id` |

---

## 💻 Cara Menjalankan Secara Lokal (Local Development)

### 1. Kloning Repositori & Masuk ke Folder Project
```bash
git clone https://github.com/username/MyPocket.git
cd MyPocket
```

### 2. Install Dependensi
```bash
npm install
```

### 3. Setup File Konfigurasi Environment
Salin file `.env.example` ke `.env.local` lalu masukkan kunci Supabase Anda:
```bash
cp .env.example .env.local
```

> **Catatan**: Untuk eksplorasi cepat tanpa konfigurasi Supabase, Anda dapat masuk dengan akun demo bawaan (`smith@example.com` / `password123`, PIN: `1234`).

### 4. Jalankan Development Server
```bash
npm run dev
```

Buka browser Anda dan kunjungi:
👉 **[http://localhost:3000](http://localhost:3000)**

---

## 📂 Struktur Direktori Project

```text
MyPocket/
├── .env.example                     # Contoh template variabel lingkungan
├── .env.local                       # Kredensial Supabase lokal (git-ignored)
├── package.json                     # Konfigurasi dependensi project
├── README.md                        # Dokumentasi teknis & panduan lengkap
├── supabase/
│   ├── schema.sql                   # Skema SQL PostgreSQL lengkap untuk Supabase
│   └── migrations/
│       └── 20261202_fix_triggers_and_security.sql # Migrasi perbaikan trigger & tenor
├── src/
│   ├── app/
│   │   ├── api/                     # BFF Server API Route Handlers (Auth, Finance, Security)
│   │   ├── globals.css              # Sistem styling global, shadow layer & themes
│   │   ├── layout.tsx               # Root layout Next.js dengan ThemeProvider
│   │   └── page.tsx                 # Root view orchestrator & modal wrappers
│   ├── components/
│   │   ├── auth/
│   │   │   ├── LockScreen.tsx       # Layar kunci mPIN & WebAuthn biometrik
│   │   │   └── LoginView.tsx        # Layar autentikasi masuk / daftar
│   │   ├── modals/                  # 15+ Popup & Action Sheets borderless
│   │   │   ├── AddPocketModal.tsx
│   │   │   ├── AddTransactionModal.tsx
│   │   │   ├── AssetManagementModal.tsx
│   │   │   ├── DebtManagementModal.tsx
│   │   │   ├── MovePocketFundsModal.tsx
│   │   │   └── ...
│   │   ├── navigation/
│   │   │   └── BottomNav.tsx        # Navigasi bawah dengan floating (+) action
│   │   └── views/                   # 5 Tampilan Utama Aplikasi
│   │       ├── HomeView.tsx         # Dashboard utama
│   │       ├── AnalyticsView.tsx    # Analisis & statistik grafik
│   │       ├── WalletView.tsx       # Hub Dompet & Keuangan (7 sub-views)
│   │       ├── TransactionsView.tsx # Rincian riwayat transaksi & pencarian
│   │       └── SettingsView.tsx     # Profil & pengaturan preferensi
│   ├── context/
│   │   ├── AuthContext.tsx          # State sesi autentikasi, mPIN & WebAuthn
│   │   ├── FinanceContext.tsx       # State reaktif keuangan global & sinkronisasi BFF
│   │   ├── LanguageContext.tsx      # Sistem bilingual (Bahasa Indonesia & Inggris)
│   │   └── ThemeContext.tsx         # Manajemen tema gelap / terang
│   ├── lib/
│   │   ├── server/
│   │   │   ├── supabaseServer.ts    # Server-only Supabase client, cookies & hashing PIN
│   │   │   └── financeMappers.ts    # Mapper & rekonsiliasi saldo server-side
│   │   ├── dataService.ts           # Service kalkulasi & cache lokal terisolasi
│   │   ├── dummyData.ts             # Data inisial bawaan demo
│   │   ├── supabaseClient.ts        # Flag aman sisi klien (tanpa kredensial API)
│   │   └── supabaseService.ts       # Klien HTTP BFF ke endpoint `/api/*` internal
│   └── types/
│       └── index.ts                 # TypeScript types & interface komprehensif
```

---

## 🌐 Panduan Deployment ke Vercel

MyPocket dirancang khusus agar siap di-deploy secara instan ke platform cloud **Vercel**:

1. Lakukan *Push* kode project ke repositori GitHub / GitLab / Bitbucket Anda:
   ```bash
   git add .
   git commit -m "feat: complete supabase database schema and documentation"
   git push origin main
   ```
2. Buka dashboard [Vercel](https://vercel.com) dan klik **"Add New"** > **"Project"**.
3. Pilih repositori GitHub `MyPocket` Anda dan klik **"Import"**.
4. Pada bagian **Environment Variables**, tambahkan variabel server-side berikut (jangan gunakan prefix `NEXT_PUBLIC_`):
   - `SUPABASE_URL` = *(URL Project Supabase Anda)*
   - `SUPABASE_ANON_KEY` = *(Anon Public Key Supabase Anda)*
   - `PIN_PEPPER` = *(Opsional: string acak rahasia untuk hashing mPIN)*
5. Klik **"Deploy"**.
6. Dalam waktu kurang dari 2 menit, aplikasi MyPocket Anda sudah tayang secara langsung di internet dengan performa Edge CDN kelas dunia! 🚀

---

<p align="center">
  Dibuat dengan ❤️ untuk kemudahan pengelolaan finansial masa depan yang rapi, aman, dan estetik.
</p>
