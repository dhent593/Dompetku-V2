import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { Transaction, Pocket } from '@/types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number, prefix: string = 'Rp'): string {
  const rounded = Math.round(Number(amount) || 0);
  const formatted = Math.abs(rounded).toLocaleString('id-ID', {
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  });
  return `${prefix}${formatted}`;
}

export function formatCardNumber(mask: string): string {
  return mask;
}

/**
 * Formats a raw numeric string or number with Indonesian thousand dots (.)
 * Example: "1000" -> "1.000", "1000000" -> "1.000.000"
 */
export function formatNumberInput(value: string | number | undefined | null): string {
  if (value === '' || value === null || value === undefined) return '';
  const digits = String(value).replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('id-ID');
}

/**
 * Parses a dot-separated string into a clean numeric number
 * Example: "1.000.000" -> 1000000
 */
export function parseNumberInput(value: string | number | undefined | null): number {
  if (typeof value === 'number') return isNaN(value) ? 0 : value;
  if (!value) return 0;
  const digits = String(value).replace(/\D/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

/**
 * Returns local YYYY-MM-DD string without UTC offset issues
 */
export function getLocalDateString(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Formats a transaction date string (YYYY-MM-DD) into readable localized format
 * Example: "2026-11-19" -> "19 Nov 2026" (ID) or "Nov 19, 2026" (EN)
 */
export function formatTxDate(dateStr: string, language: 'id' | 'en' = 'id'): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    const d = new Date(year, month, day);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString(language === 'id' ? 'id-ID' : 'en-US', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }
  }
  const d = new Date(dateStr);
  if (!isNaN(d.getTime())) {
    return d.toLocaleDateString(language === 'id' ? 'id-ID' : 'en-US', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }
  return dateStr;
}

/**
 * Formats full transaction date & time for clean card display
 * Example: "19 Nov 2026, 09:50 AM"
 */
export function formatTxDateTime(dateStr: string, timeStr?: string, language: 'id' | 'en' = 'id'): string {
  const formattedDate = formatTxDate(dateStr, language);
  if (!formattedDate) return timeStr || '';
  if (!timeStr) return formattedDate;
  return `${formattedDate}, ${timeStr}`;
}

/**
 * Dynamically computes date group based on current local date vs tx.date
 * Returns: 'TODAY' | 'YESTERDAY' | 'EARLIER THIS WEEK' | 'OLDER'
 */
export function computeTxDateGroup(dateStr: string): 'TODAY' | 'YESTERDAY' | 'EARLIER THIS WEEK' | 'OLDER' {
  if (!dateStr) return 'OLDER';
  const now = new Date();
  const todayStr = getLocalDateString(now);

  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayStr = getLocalDateString(yesterday);

  if (dateStr === todayStr) return 'TODAY';
  if (dateStr === yesterdayStr) return 'YESTERDAY';

  const parts = dateStr.split('-');
  if (parts.length === 3) {
    const txDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffTime = todayDate.getTime() - txDate.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays > 1 && diffDays <= 7) {
      return 'EARLIER THIS WEEK';
    }
  }

  return 'OLDER';
}

/**
 * Checks whether a transaction represents an internal pocket-to-pocket fund transfer
 * (as opposed to an external income/expense transaction categorized as Transfer Out/In).
 */
export function isInternalPocketTransfer(tx: Transaction, pockets: Pocket[] = []): boolean {
  if (tx.category !== 'transfer') return false;
  if (tx.recipient) {
    const matchedRecipient = pockets.some(
      (p) => p.id === tx.recipient || p.name.toLowerCase() === tx.recipient?.toLowerCase()
    );
    if (matchedRecipient) return true;
  }
  if (tx.title?.startsWith('Pindah Dana:') || tx.note?.startsWith('Pindah dana dari ')) {
    return true;
  }
  return false;
}

/**
 * Resolves pocket label for a transaction (e.g. "Mandiri", "Mandiri → BRI")
 */
export function getTxPocketLabel(tx: Transaction, pockets: Pocket[] = []): string {
  if (isInternalPocketTransfer(tx, pockets)) {
    const srcPocket = pockets.find((p) => p.id === tx.pocketId)?.name || tx.pocketName || 'Asal';
    const parsedTitleDest = tx.title?.includes('→') ? tx.title.split('→')[1]?.trim() : undefined;
    const dstPocket =
      pockets.find((p) => p.id === tx.recipient || p.name.toLowerCase() === tx.recipient?.toLowerCase())?.name ||
      parsedTitleDest ||
      tx.recipient ||
      'Tujuan';
    return `${srcPocket} → ${dstPocket}`;
  }
  const pocket = pockets.find((p) => p.id === tx.pocketId)?.name || tx.pocketName;
  if (pocket) return pocket;
  if (tx.cardNumber) return tx.cardNumber;
  return '';
}

/**
 * Returns canonical iconName for a transaction category & type
 */
export function getCategoryIconName(
  category: Transaction['category'],
  type: Transaction['type']
): string {
  switch (category) {
    case 'shopping':
      return 'ShoppingBag';
    case 'bill':
      return 'Wifi';
    case 'salary':
      return 'ArrowDownLeft';
    case 'travel':
      return 'Car';
    case 'investment':
      return 'Building2';
    case 'food':
      return 'Utensils';
    case 'health':
      return 'Heart';
    case 'education':
      return 'GraduationCap';
    case 'entertainment':
      return 'Film';
    case 'family':
      return 'Home';
    case 'gift':
      return 'Gift';
    case 'transfer':
      return 'ArrowRightLeft';
    default:
      return type === 'income' ? 'ArrowDownLeft' : 'ArrowUpRight';
  }
}

/**
 * Computes local epoch timestamp from YYYY-MM-DD while preserving time-of-day
 */
export function computeTxTimestamp(dateStr: string, referenceTimestamp?: number): number {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return referenceTimestamp || Date.now();
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  const ref = referenceTimestamp ? new Date(referenceTimestamp) : new Date();
  const d = new Date(year, month, day, ref.getHours(), ref.getMinutes(), ref.getSeconds(), ref.getMilliseconds());
  return isNaN(d.getTime()) ? Date.now() : d.getTime();
}

const CATEGORY_SEARCH_KEYWORDS: Record<Transaction['category'], string> = {
  food: 'food makan makanan jajan kuliner',
  shopping: 'shopping belanja beli barang',
  bill: 'bill tagihan wifi kuota listrik air cicilan',
  salary: 'salary gaji upah pendapatan',
  travel: 'travel transportasi bensin parkir ojol tiket',
  investment: 'investment investasi aset saham reksadana tabungan',
  entertainment: 'entertainment hiburan self reward nonton game',
  health: 'health kesehatan dokter obat rumah sakit',
  education: 'education pendidikan sekolah kuliah kursus buku',
  family: 'family keluarga orang tua anak',
  gift: 'gift hadiah donasi bonus uang saku',
  transfer: 'transfer pindah dana kirim saldo',
  other: 'other lainnya',
};

/**
 * Checks if a transaction matches a search query across title, note, amount,
 * pocket source/destination labels, and bilingual category keywords.
 */
export function matchesTransactionSearch(
  tx: Transaction,
  query: string,
  pockets: Pocket[] = []
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  if (tx.title.toLowerCase().includes(q)) return true;
  if (tx.note && tx.note.toLowerCase().includes(q)) return true;
  if (tx.amount.toString().includes(q)) return true;

  // Match formatted currency queries such as "50.000", "50,000", or "Rp50.000"
  if (/^(rp)?[\d.,\s]+$/i.test(q)) {
    const digitsOnly = q.replace(/[^\d]/g, '');
    if (digitsOnly.length > 0 && tx.amount.toString().includes(digitsOnly)) {
      return true;
    }
  }

  const catKeywords = CATEGORY_SEARCH_KEYWORDS[tx.category] || tx.category;
  if (catKeywords.includes(q)) return true;

  const pocketLabel = getTxPocketLabel(tx, pockets).toLowerCase();
  if (pocketLabel && pocketLabel.includes(q)) return true;

  return false;
}



