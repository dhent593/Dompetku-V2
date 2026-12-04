import readXlsxFile from 'read-excel-file/browser';
import writeXlsxFile from 'write-excel-file/browser';
import { Pocket, Transaction, TransactionCategory } from '@/types';
import { POCKET_COLOR_PRESETS } from '@/lib/dummyData';
import { getLocalDateString } from '@/lib/utils';

export type ImportedRowKind = 'income' | 'expense' | 'transfer';

export interface ParsedImportRow {
  rowNumber: number;
  status: 'valid' | 'duplicate' | 'error';
  errorMessage?: string;
  kind: ImportedRowKind;
  type: 'income' | 'expense';
  amount: number;
  date: string;
  category: TransactionCategory;
  rawCategory: string;
  title: string;
  note: string;
  rawSourcePocket: string;
  rawDestPocket: string;
  sourcePocketKey: string;
  destPocketKey: string;
}

export interface DetectedPocketConfig {
  key: string;
  displayName: string;
  action: 'existing' | 'create' | 'none';
  targetPocketId: string; // existing pocket ID when action === 'existing', or ''
  initialBalance: number;
  color: string;
  iconName: string;
}

export interface ImportParseResult {
  rows: ParsedImportRow[];
  detectedPockets: DetectedPocketConfig[];
  detectedSheetName?: string;
}

/**
 * Normalizes pocket display labels (collapses multiple spaces & "( Cash)" -> "(Cash)")
 */
export function normalizePocketDisplayName(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')');
}

/**
 * Canonical lookup key for pocket names
 */
export function normalizePocketKey(name: string): string {
  return normalizePocketDisplayName(name)
    .replace(/^kantong\s+/i, '')
    .toLowerCase();
}

function choosePocketVisuals(name: string, index: number): { color: string; iconName: string } {
  const color = POCKET_COLOR_PRESETS[index % POCKET_COLOR_PRESETS.length]?.hex || '#635BFF';
  const lower = name.toLowerCase();
  let iconName = 'Wallet';
  if (lower.includes('darurat') || lower.includes('emergency')) {
    iconName = 'Shield';
  } else if (
    lower.includes('mandiri') ||
    lower.includes('bri') ||
    lower.includes('bca') ||
    lower.includes('bni') ||
    lower.includes('muamalat') ||
    lower.includes('jago') ||
    lower.includes('bank')
  ) {
    iconName = 'Landmark';
  } else if (lower.includes('liburan') || lower.includes('travel')) {
    iconName = 'Plane';
  } else if (lower.includes('bisnis') || lower.includes('usaha')) {
    iconName = 'Briefcase';
  } else if (lower.includes('rumah') || lower.includes('kos')) {
    iconName = 'Home';
  }
  return { color, iconName };
}

function parseExcelDateValue(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null;

  if (val instanceof Date && !isNaN(val.getTime())) {
    const y = val.getUTCFullYear();
    const m = String(val.getUTCMonth() + 1).padStart(2, '0');
    const d = String(val.getUTCDate()).padStart(2, '0');
    if (y >= 1970 && y <= 2100) return `${y}-${m}-${d}`;
    return null;
  }

  // Handle Excel serial numbers if any parser passes them raw
  if (typeof val === 'number' && val > 20000 && val < 90000) {
    const utcMs = Math.round((val - 25569) * 86400 * 1000);
    const d = new Date(utcMs);
    if (!isNaN(d.getTime())) {
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
        d.getUTCDate()
      ).padStart(2, '0')}`;
    }
  }

  const raw = String(val).trim();
  if (!raw) return null;

  // YYYY-MM-DD or YYYY/MM/DD (including ISO timestamps)
  const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    const m = parseInt(isoMatch[2], 10);
    const d = parseInt(isoMatch[3], 10);
    if (y >= 1970 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const d = parseInt(dmyMatch[1], 10);
    const m = parseInt(dmyMatch[2], 10);
    const y = parseInt(dmyMatch[3], 10);
    if (y >= 1970 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  const parsed = new Date(raw);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = parsed.getMonth() + 1;
    const d = parsed.getDate();
    if (y >= 1970 && y <= 2100) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  return null;
}

function parseAmountValue(val: unknown): { amount: number; isNegative: boolean } {
  if (val === null || val === undefined || val === '') {
    return { amount: 0, isNegative: false };
  }
  if (typeof val === 'number') {
    if (isNaN(val)) return { amount: 0, isNegative: false };
    return { amount: Math.abs(Math.round(val)), isNegative: val < 0 };
  }

  let str = String(val).trim();
  const isNegative = str.startsWith('-') || (str.startsWith('(') && str.endsWith(')'));
  str = str.replace(/rp|idr|\s|\(|\)|-/gi, '');

  if (!str) return { amount: 0, isNegative };

  // Handle formatted Indonesian / US numbers:
  // "150.000,00" -> 150000 | "150,000.00" -> 150000 | "150.000" -> 150000
  if (str.includes('.') && str.includes(',')) {
    const lastDot = str.lastIndexOf('.');
    const lastComma = str.lastIndexOf(',');
    if (lastComma > lastDot) {
      str = str.slice(0, lastComma).replace(/\./g, '');
    } else {
      str = str.slice(0, lastDot).replace(/,/g, '');
    }
  } else if (/^\d{1,3}(\.\d{3})+$/.test(str)) {
    str = str.replace(/\./g, '');
  } else if (/^\d{1,3}(,\d{3})+$/.test(str)) {
    str = str.replace(/,/g, '');
  } else {
    str = str.replace(/,/g, '.');
  }

  const num = Number(str);
  if (isNaN(num) || !isFinite(num)) return { amount: 0, isNegative };
  return { amount: Math.abs(Math.round(num)), isNegative };
}

export function mapImportedCategory(rawCategory: string, kind: ImportedRowKind): TransactionCategory {
  if (kind === 'transfer') return 'transfer';

  const cat = rawCategory.trim().toLowerCase();
  if (!cat) return kind === 'income' ? 'other' : 'other';

  if (
    cat.includes('makan') ||
    cat.includes('minum') ||
    cat.includes('jajan') ||
    cat.includes('food') ||
    cat.includes('kopi') ||
    cat.includes('kuliner')
  ) {
    return 'food';
  }
  if (
    cat.includes('beli barang') ||
    cat.includes('belanja') ||
    cat.includes('shopping') ||
    cat.includes('grocer') ||
    cat.includes('kebutuhan')
  ) {
    return 'shopping';
  }
  if (cat.includes('gaji') || cat.includes('salary') || cat.includes('upah') || cat.includes('pendapatan')) {
    return 'salary';
  }
  if (
    cat.includes('hadiah') ||
    cat.includes('gift') ||
    cat.includes('thr') ||
    cat.includes('bonus') ||
    cat.includes('donasi') ||
    cat.includes('amal') ||
    cat.includes('sedekah') ||
    cat.includes('uang saku')
  ) {
    return 'gift';
  }
  if (
    cat.includes('self reward') ||
    cat.includes('hiburan') ||
    cat.includes('entertain') ||
    cat.includes('hobi') ||
    cat.includes('game') ||
    cat.includes('film')
  ) {
    return 'entertainment';
  }
  if (
    cat.includes('tagihan') ||
    cat.includes('bill') ||
    cat.includes('listrik') ||
    cat.includes('air') ||
    cat.includes('wifi') ||
    cat.includes('internet') ||
    cat.includes('utilitas') ||
    cat.includes('pulsa') ||
    cat.includes('kuota')
  ) {
    return 'bill';
  }
  if (
    cat.includes('transport') ||
    cat.includes('travel') ||
    cat.includes('perjalanan') ||
    cat.includes('bensin') ||
    cat.includes('parkir') ||
    cat.includes('tiket')
  ) {
    return 'travel';
  }
  if (
    cat.includes('invest') ||
    cat.includes('saham') ||
    cat.includes('reksadana') ||
    cat.includes('tabung') ||
    cat.includes('emas')
  ) {
    return 'investment';
  }
  if (cat.includes('sehat') || cat.includes('health') || cat.includes('medis') || cat.includes('dokter') || cat.includes('obat')) {
    return 'health';
  }
  if (cat.includes('pendidik') || cat.includes('educat') || cat.includes('kursus') || cat.includes('sekolah') || cat.includes('kuliah')) {
    return 'education';
  }
  if (cat.includes('keluarga') || cat.includes('family') || cat.includes('rumah tangga')) {
    return 'family';
  }
  if (cat.includes('transfer') || cat.includes('pindah')) {
    return 'transfer';
  }

  return 'other';
}

function parseCsvRows(text: string): string[][] {
  const cleanText = text.replace(/^\uFEFF/, '');
  const lines = cleanText.split(/\r\n|\n|\r/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];

  // Auto-detect semicolon vs comma delimiter from first few non-empty lines
  const sample = lines.slice(0, 5).join('\n');
  const commaCount = (sample.match(/,/g) || []).length;
  const semiCount = (sample.match(/;/g) || []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  const result: string[][] = [];
  for (const line of lines) {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    result.push(cells);
  }
  return result;
}

interface ColumnMap {
  jenis?: number;
  nominal?: number;
  pemasukan?: number;
  pengeluaran?: number;
  kantongAsal?: number;
  kantongTujuan?: number;
  kantong?: number;
  kategori?: number;
  tanggal?: number;
  keterangan?: number;
  catatan?: number;
}

function detectHeaderRow(rows: unknown[][]): { headerRowIndex: number; columns: ColumnMap } | null {
  const maxScan = Math.min(rows.length, 20);
  let bestScore = 0;
  let bestIndex = -1;
  let bestMap: ColumnMap = {};

  for (let r = 0; r < maxScan; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;

    const map: ColumnMap = {};
    let score = 0;

    for (let c = 0; c < row.length; c++) {
      const cell = String(row[c] ?? '').trim().toLowerCase();
      if (!cell) continue;

      if (
        map.jenis === undefined &&
        (cell === 'jenis' || cell === 'tipe' || cell === 'type' || cell === 'jenis transaksi' || cell === 'tipe transaksi')
      ) {
        map.jenis = c;
        score += 2;
      } else if (
        map.nominal === undefined &&
        (cell === 'nominal' || cell === 'jumlah' || cell === 'amount' || cell === 'nilai' || cell === 'nominal (rp)')
      ) {
        map.nominal = c;
        score += 2;
      } else if (map.pemasukan === undefined && (cell === 'pemasukan' || cell === 'kredit' || cell === 'income' || cell === 'masuk')) {
        map.pemasukan = c;
        score += 1;
      } else if (map.pengeluaran === undefined && (cell === 'pengeluaran' || cell === 'debit' || cell === 'expense' || cell === 'keluar')) {
        map.pengeluaran = c;
        score += 1;
      } else if (
        map.kantongAsal === undefined &&
        (cell === 'kantong asal' || cell === 'source pocket' || cell === 'dari kantong' || cell === 'asal')
      ) {
        map.kantongAsal = c;
        score += 2;
      } else if (
        map.kantongTujuan === undefined &&
        (cell === 'kantong tujuan' || cell === 'destination pocket' || cell === 'ke kantong' || cell === 'tujuan' || cell === 'target pocket')
      ) {
        map.kantongTujuan = c;
        score += 2;
      } else if (
        map.kantong === undefined &&
        (cell === 'kantong' || cell === 'pocket' || cell === 'dompet' || cell === 'rekening' || cell === 'akun' || cell === 'kantong digunakan')
      ) {
        map.kantong = c;
        score += 2;
      } else if (map.kategori === undefined && (cell === 'kategori' || cell === 'category')) {
        map.kategori = c;
        score += 2;
      } else if (map.tanggal === undefined && (cell === 'tanggal' || cell === 'date' || cell === 'tgl' || cell === 'tanggal transaksi')) {
        map.tanggal = c;
        score += 2;
      } else if (
        map.keterangan === undefined &&
        (cell === 'keterangan' || cell === 'judul' || cell === 'title' || cell === 'deskripsi' || cell === 'description' || cell === 'uraian')
      ) {
        map.keterangan = c;
        score += 2;
      } else if (map.catatan === undefined && (cell === 'catatan' || cell === 'note' || cell === 'notes')) {
        map.catatan = c;
        score += 1;
      }
    }

    if (score > bestScore && score >= 4) {
      bestScore = score;
      bestIndex = r;
      bestMap = map;
    }
  }

  if (bestIndex === -1) return null;
  return { headerRowIndex: bestIndex, columns: bestMap };
}

export async function parseImportFile(
  file: File,
  existingPockets: Pocket[],
  existingTransactions: Transaction[],
  language: 'id' | 'en' = 'id'
): Promise<ImportParseResult> {
  const isEn = language === 'en';
  const fileName = file.name.toLowerCase();
  let rawRows: unknown[][] = [];
  let detectedSheetName: string | undefined;

  if (fileName.endsWith('.csv') || file.type === 'text/csv') {
    const text = await file.text();
    rawRows = parseCsvRows(text);
    detectedSheetName = 'CSV';
  } else if (fileName.endsWith('.xlsx')) {
    const sheets = await readXlsxFile(file);
    if (!sheets || sheets.length === 0) {
      throw new Error(
        isEn
          ? 'The Excel file is empty or contains no worksheets.'
          : 'File Excel kosong atau tidak memiliki sheet.'
      );
    }
    // Prefer the first sheet that contains recognizable transaction headers
    for (const sh of sheets) {
      if (detectHeaderRow(sh.data)) {
        rawRows = sh.data;
        detectedSheetName = sh.sheet;
        break;
      }
    }
    if (rawRows.length === 0) {
      rawRows = sheets[0].data;
      detectedSheetName = sheets[0].sheet;
    }
  } else if (fileName.endsWith('.xls')) {
    throw new Error(
      isEn
        ? 'Legacy .xls format is not supported yet. Please re-save as .xlsx or .csv from Excel / Google Sheets.'
        : 'Format .xls lawas belum didukung. Silakan simpan ulang sebagai .xlsx atau .csv dari Excel / Google Sheets.'
    );
  } else {
    throw new Error(
      isEn
        ? 'Unsupported file format. Please upload an .xlsx or .csv file.'
        : 'Format file tidak didukung. Gunakan file .xlsx atau .csv.'
    );
  }

  const headerDetection = detectHeaderRow(rawRows);
  if (!headerDetection) {
    throw new Error(
      isEn
        ? 'Could not recognize column headers. Make sure your file includes columns such as Type, Amount, Source/Destination Pocket (or Pocket), Category, Date, and Description.'
        : 'Header kolom tidak dikenali. Pastikan file memiliki kolom seperti Jenis, Nominal, Kantong Asal/Tujuan (atau Kantong), Kategori, Tanggal, dan Keterangan.'
    );
  }

  const { headerRowIndex, columns } = headerDetection;

  const existingSignatures = new Set(
    existingTransactions.map(
      (t) => `${t.date}|${t.type}|${Math.round(t.amount)}|${(t.title || '').trim().toLowerCase()}`
    )
  );

  const existingByKey = new Map<string, Pocket>();
  for (const p of existingPockets) {
    existingByKey.set(normalizePocketKey(p.name), p);
  }

  const parsedRows: ParsedImportRow[] = [];
  const detectedPocketMap = new Map<string, DetectedPocketConfig>();
  let newPocketColorIdx = 0;

  const ensureDetectedPocket = (displayName: string) => {
    if (!displayName) return;
    const key = normalizePocketKey(displayName);
    if (!key || detectedPocketMap.has(key)) return;

    const existing = existingByKey.get(key);
    const visuals = choosePocketVisuals(displayName, newPocketColorIdx++);
    detectedPocketMap.set(key, {
      key,
      displayName: existing ? existing.name : displayName,
      action: existing ? 'existing' : 'create',
      targetPocketId: existing ? existing.id : '',
      initialBalance: 0,
      color: existing ? existing.color : visuals.color,
      iconName: existing ? existing.iconName : visuals.iconName,
    });
  };

  for (let r = headerRowIndex + 1; r < rawRows.length; r++) {
    const row = rawRows[r];
    if (!Array.isArray(row)) continue;

    // Skip fully blank rows
    const hasAnyValue = row.some((cell) => cell !== null && cell !== undefined && String(cell).trim() !== '');
    if (!hasAnyValue) continue;

    const rawJenis = columns.jenis !== undefined ? String(row[columns.jenis] ?? '').trim() : '';
    const rawNominal = columns.nominal !== undefined ? row[columns.nominal] : undefined;
    const rawIn = columns.pemasukan !== undefined ? row[columns.pemasukan] : undefined;
    const rawOut = columns.pengeluaran !== undefined ? row[columns.pengeluaran] : undefined;
    const rawSrc = columns.kantongAsal !== undefined ? normalizePocketDisplayName(row[columns.kantongAsal]) : '';
    const rawDst = columns.kantongTujuan !== undefined ? normalizePocketDisplayName(row[columns.kantongTujuan]) : '';
    const rawSinglePocket = columns.kantong !== undefined ? normalizePocketDisplayName(row[columns.kantong]) : '';
    const rawCategory = columns.kategori !== undefined ? String(row[columns.kategori] ?? '').trim() : '';
    const rawDate = columns.tanggal !== undefined ? row[columns.tanggal] : undefined;
    const rawDesc = columns.keterangan !== undefined ? String(row[columns.keterangan] ?? '').trim() : '';
    const rawExtraNote = columns.catatan !== undefined ? String(row[columns.catatan] ?? '').trim() : '';

    // Determine kind & amount
    let kind: ImportedRowKind = 'expense';
    let amount = 0;

    if (rawNominal !== undefined && rawNominal !== null && String(rawNominal).trim() !== '') {
      const parsedAmt = parseAmountValue(rawNominal);
      amount = parsedAmt.amount;

      const lowerJenis = rawJenis.toLowerCase();
      if (
        lowerJenis.includes('transfer') ||
        lowerJenis.includes('pindah') ||
        lowerJenis.includes('mutasi')
      ) {
        kind = 'transfer';
      } else if (
        lowerJenis.includes('pemasukan') ||
        lowerJenis.includes('masuk') ||
        lowerJenis.includes('income') ||
        lowerJenis.includes('kredit') ||
        lowerJenis === 'in'
      ) {
        kind = 'income';
      } else if (
        lowerJenis.includes('pengeluaran') ||
        lowerJenis.includes('keluar') ||
        lowerJenis.includes('expense') ||
        lowerJenis.includes('debit') ||
        lowerJenis === 'out'
      ) {
        kind = 'expense';
      } else if (parsedAmt.isNegative) {
        kind = 'expense';
      } else if (rawDst && !rawSrc && columns.kantongTujuan !== undefined) {
        kind = 'income';
      } else {
        kind = 'expense';
      }
    } else if (columns.pemasukan !== undefined || columns.pengeluaran !== undefined) {
      const parsedIn = parseAmountValue(rawIn);
      const parsedOut = parseAmountValue(rawOut);
      if (parsedIn.amount > 0 && parsedOut.amount === 0) {
        kind = 'income';
        amount = parsedIn.amount;
      } else if (parsedOut.amount > 0 && parsedIn.amount === 0) {
        kind = 'expense';
        amount = parsedOut.amount;
      } else {
        amount = parsedIn.amount || parsedOut.amount;
        kind = parsedIn.amount > 0 ? 'income' : 'expense';
      }
    }

    const parsedDate = parseExcelDateValue(rawDate);
    const mappedCategory = mapImportedCategory(rawCategory, kind);

    // Resolve pockets per row kind
    let effectiveSource = '';
    let effectiveDest = '';
    if (kind === 'transfer') {
      effectiveSource = rawSrc || rawSinglePocket;
      effectiveDest = rawDst;
    } else if (kind === 'income') {
      // User's format puts income pocket in Kantong Tujuan; also fall back to Kantong or Kantong Asal
      effectiveDest = rawDst || rawSinglePocket || rawSrc;
    } else {
      // Expense uses Kantong Asal; fall back to Kantong or Kantong Tujuan
      effectiveSource = rawSrc || rawSinglePocket || rawDst;
    }

    const cleanDesc = rawDesc === '-' ? '' : rawDesc;
    const title =
      cleanDesc ||
      (kind === 'transfer' && effectiveSource && effectiveDest
        ? `Pindah Dana: ${effectiveSource} → ${effectiveDest}`
        : rawCategory || (kind === 'income' ? 'Pemasukan' : 'Pengeluaran'));

    const note =
      rawExtraNote ||
      (kind === 'transfer' && effectiveSource && effectiveDest && cleanDesc
        ? `Pindah dana dari ${effectiveSource} ke ${effectiveDest}`
        : '');

    let status: ParsedImportRow['status'] = 'valid';
    let errorMessage: string | undefined;

    if (!parsedDate) {
      status = 'error';
      errorMessage = isEn ? 'Invalid or empty date.' : 'Tanggal tidak valid atau kosong.';
    } else if (!amount || amount <= 0) {
      status = 'error';
      errorMessage = isEn ? 'Amount must be greater than 0.' : 'Nominal harus lebih besar dari 0.';
    } else if (kind === 'transfer' && (!effectiveSource || !effectiveDest)) {
      status = 'error';
      errorMessage = isEn
        ? 'Transfer rows must specify both Source Pocket and Destination Pocket.'
        : 'Baris Transfer wajib mengisi Kantong Asal dan Kantong Tujuan.';
    } else if (
      kind === 'transfer' &&
      normalizePocketKey(effectiveSource) === normalizePocketKey(effectiveDest)
    ) {
      status = 'error';
      errorMessage = isEn
        ? 'Source Pocket and Destination Pocket cannot be the same on a Transfer.'
        : 'Kantong Asal dan Kantong Tujuan pada Transfer tidak boleh sama.';
    }

    const txType: 'income' | 'expense' = kind === 'income' ? 'income' : 'expense';
    const sig = `${parsedDate || ''}|${txType}|${amount}|${title.trim().toLowerCase()}`;
    if (status === 'valid' && existingSignatures.has(sig)) {
      status = 'duplicate';
    }

    if (status !== 'error') {
      if (effectiveSource) ensureDetectedPocket(effectiveSource);
      if (effectiveDest) ensureDetectedPocket(effectiveDest);
    }

    parsedRows.push({
      rowNumber: r + 1,
      status,
      errorMessage,
      kind,
      type: txType,
      amount,
      date: parsedDate || '',
      category: mappedCategory,
      rawCategory,
      title,
      note,
      rawSourcePocket: effectiveSource,
      rawDestPocket: effectiveDest,
      sourcePocketKey: effectiveSource ? normalizePocketKey(effectiveSource) : '',
      destPocketKey: effectiveDest ? normalizePocketKey(effectiveDest) : '',
    });
  }

  return {
    rows: parsedRows,
    detectedPockets: Array.from(detectedPocketMap.values()),
    detectedSheetName,
  };
}

export async function downloadExcelImportTemplate(pockets: Pocket[], language: 'id' | 'en'): Promise<void> {
  const today = getLocalDateString();
  const samplePocketA = pockets[0]?.name || 'Mandiri';
  const samplePocketB = pockets[1]?.name || 'BRI';

  const headerStyle = { fontWeight: 'bold' as const, backgroundColor: '#EEF2FF', color: '#1E293B' };

  const transaksiSheet = {
    sheet: 'Transaksi',
    columns: [
      { width: 15 },
      { width: 14 },
      { width: 22 },
      { width: 22 },
      { width: 18 },
      { width: 14 },
      { width: 32 },
    ],
    data: [
      [
        { value: 'Jenis', ...headerStyle },
        { value: 'Nominal', ...headerStyle },
        { value: 'Kantong Asal', ...headerStyle },
        { value: 'Kantong Tujuan', ...headerStyle },
        { value: 'Kategori', ...headerStyle },
        { value: 'Tanggal', ...headerStyle },
        { value: 'Keterangan', ...headerStyle },
      ],
      [
        { value: 'Pengeluaran' },
        { value: 25000, type: Number },
        { value: samplePocketA },
        { value: '' },
        { value: 'Makan' },
        { value: today },
        { value: 'Makan siang' },
      ],
      [
        { value: 'Pemasukan' },
        { value: 3000000, type: Number },
        { value: '' },
        { value: samplePocketB },
        { value: 'Gaji' },
        { value: today },
        { value: 'Gaji bulanan' },
      ],
      [
        { value: 'Transfer' },
        { value: 500000, type: Number },
        { value: samplePocketB },
        { value: samplePocketA },
        { value: 'Transfer Internal' },
        { value: today },
        { value: 'Nabung rutin' },
      ],
    ],
  };

  const isEn = language === 'en';
  const guideTitle = isEn ? 'Guide & Active Pockets' : 'Panduan & Kantong Aktif';
  const activePocketsList =
    pockets.length > 0
      ? pockets.map((p) => [{ value: p.name }, { value: Math.round(Number(p.balance) || 0), type: Number }])
      : [[{ value: 'Mandiri' }, { value: 0, type: Number }]];

  const panduanSheet = {
    sheet: isEn ? 'Guide' : 'Panduan',
    columns: [{ width: 28 }, { width: 26 }],
    data: [
      [{ value: guideTitle, ...headerStyle }, { value: isEn ? 'Current Balance' : 'Saldo Saat Ini', ...headerStyle }],
      ...activePocketsList,
      [{ value: '' }, { value: '' }],
      [
        { value: isEn ? 'Supported Types' : 'Jenis yang Didukung', ...headerStyle },
        { value: isEn ? 'Pocket Columns Used' : 'Kolom Kantong yang Dipakai', ...headerStyle },
      ],
      [{ value: isEn ? 'Pengeluaran / Expense' : 'Pengeluaran' }, { value: isEn ? 'Source Pocket (Kantong Asal)' : 'Kantong Asal' }],
      [{ value: isEn ? 'Pemasukan / Income' : 'Pemasukan' }, { value: isEn ? 'Destination Pocket (Kantong Tujuan)' : 'Kantong Tujuan' }],
      [{ value: 'Transfer' }, { value: isEn ? 'Source & Destination Pocket' : 'Kantong Asal & Kantong Tujuan' }],
      [{ value: '' }, { value: '' }],
      [
        { value: isEn ? 'Valid Categories' : 'Kategori Valid', ...headerStyle },
        { value: isEn ? 'Sample Excel Labels' : 'Contoh Label Excel', ...headerStyle },
      ],
      [{ value: 'food' }, { value: isEn ? 'Food, Snacks, Makan' : 'Makan, Jajan' }],
      [{ value: 'shopping' }, { value: isEn ? 'Shopping, Belanja' : 'Beli Barang, Belanja' }],
      [{ value: 'bill' }, { value: isEn ? 'Bills, Wifi, Tagihan' : 'Tagihan, Wifi, Kuota' }],
      [{ value: 'salary' }, { value: isEn ? 'Salary, Gaji' : 'Gaji' }],
      [{ value: 'gift' }, { value: isEn ? 'Gift, Bonus, Hadiah' : 'Hadiah, Donasi, Uang Saku' }],
      [{ value: 'entertainment' }, { value: isEn ? 'Entertainment, Self Reward' : 'Self Reward, Hiburan' }],
      [{ value: 'travel' }, { value: isEn ? 'Transport, Travel, Gas' : 'Transportasi, Bensin' }],
      [{ value: 'investment' }, { value: isEn ? 'Investment, Savings' : 'Investasi, Tabungan' }],
      [{ value: 'health / education / family / other' }, { value: isEn ? 'Health, Education, Family, Other' : 'Kesehatan, Pendidikan, Keluarga, Lainnya' }],
    ],
  };

  await writeXlsxFile([transaksiSheet, panduanSheet]).toFile('Template_Import_MyPocket.xlsx');
}
