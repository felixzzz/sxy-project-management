import { toWIBDateString } from './utils.ts';
import type {
  PaymentApplication,
  PaymentApplicationStatus,
  PaymentType,
} from '../types/payment.ts';

const ROMAN_MONTHS = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
] as const;

/**
 * Mengonversi angka bulan 1..12 menjadi angka Romawi I..XII.
 * Nilai di luar rentang atau tidak valid akan di-clamp secara aman.
 */
export function toRomanMonth(monthOneBased: number): string {
  const num = Number(monthOneBased);
  const safe = Number.isFinite(num) ? Math.trunc(num) : 1;
  const clamped = Math.min(12, Math.max(1, safe));
  return ROMAN_MONTHS[clamped - 1];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractYYYYMMDD(dateStr?: string | null): string | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  if (!trimmed) return null;

  const direct = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (direct) {
    const month = Number(direct[2]);
    const day = Number(direct[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${direct[1]}-${direct[2]}-${direct[3]}`;
    }
    return null;
  }

  const wib = toWIBDateString(trimmed);
  if (/^\d{4}-\d{2}-\d{2}$/.test(wib)) {
    return wib;
  }
  return null;
}

/**
 * Membuat nomor dokumen Payment Application otomatis dengan pola:
 * PA/{projectCode}/{YY}/{ROMAN_MONTH}/{NNN}
 */
export function generatePaymentDocumentNo(
  applicationDateStr: string,
  existingDocNos: string[],
  projectCode: string = 'SXY'
): string {
  const code = (projectCode || 'SXY').trim().toUpperCase() || 'SXY';
  const rawDate = (applicationDateStr || '').trim();
  const ymMatch = rawDate.match(/^(\d{4})-(\d{2})/);
  const normalizedDate = ymMatch ? `${ymMatch[1]}-${ymMatch[2]}` : toWIBDateString(rawDate || new Date());
  const effectiveYM = normalizedDate.match(/^(\d{4})-(\d{2})/) || toWIBDateString(new Date()).match(/^(\d{4})-(\d{2})/);

  const yearFull = effectiveYM ? effectiveYM[1] : String(new Date().getFullYear());
  const monthNum = effectiveYM ? Number(effectiveYM[2]) : new Date().getMonth() + 1;
  const yy = yearFull.slice(-2);
  const roman = toRomanMonth(monthNum);

  const pattern = new RegExp(
    `^PA/${escapeRegExp(code)}/${escapeRegExp(yy)}/${escapeRegExp(roman)}/(\\d+)$`,
    'i'
  );

  let maxSeq = 0;
  for (const docNo of existingDocNos) {
    if (typeof docNo !== 'string') continue;
    const match = docNo.trim().match(pattern);
    if (!match) continue;
    const seq = Number.parseInt(match[1], 10);
    if (Number.isFinite(seq) && seq > maxSeq) {
      maxSeq = seq;
    }
  }

  return `PA/${code}/${yy}/${roman}/${String(maxSeq + 1).padStart(3, '0')}`;
}

/**
 * Membersihkan akhiran peran dalam tanda kurung dari nama lengkap.
 * Contoh: 'Felix Salim (Project Director)' -> 'Felix Salim'.
 */
export function cleanApplicantDisplayName(fullName?: string): string {
  if (!fullName || typeof fullName !== 'string') return 'Admin Proyek';
  const cleaned = fullName.replace(/\s*\([^)]*\)\s*$/, '').trim();
  return cleaned || 'Admin Proyek';
}

/**
 * Memformat angka nominal Rupiah sesuai gaya voucher PDF (pemisah ribuan koma).
 * Contoh: 23000000 -> 'Rp 23,000,000', 0 -> 'Rp 0'.
 */
export function formatRupiahVoucher(amount: number, includePrefix: boolean = true): string {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  const isNegative = safe < 0;
  const roundedAbs = Math.round(Math.abs(safe));
  const formatted = String(roundedAbs).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const prefix = includePrefix ? 'Rp ' : '';
  return `${isNegative ? '-' : ''}${prefix}${formatted}`;
}

/**
 * Memecah tanggal YYYY-MM-DD (atau ISO string) ke 8 kotak karakter DDMMYYYY.
 */
export function splitDateTo8Boxes(dateStr?: string | null): string[] {
  const ymd = extractYYYYMMDD(dateStr);
  if (!ymd) return ['', '', '', '', '', '', '', ''];
  const [yyyy, mm, dd] = ymd.split('-');
  return `${dd}${mm}${yyyy}`.split('');
}

/**
 * Memecah tanggal YYYY-MM-DD (atau ISO string) ke 6 kotak karakter DDMMYY.
 */
export function splitDateTo6Boxes(dateStr?: string | null): string[] {
  const ymd = extractYYYYMMDD(dateStr);
  if (!ymd) return ['', '', '', '', '', ''];
  const [yyyy, mm, dd] = ymd.split('-');
  return `${dd}${mm}${yyyy.slice(-2)}`.split('');
}

/**
 * Mengubah string menjadi array tepat `boxCount` karakter huruf kapital,
 * dipadding dengan string kosong '' di sebelah kanan.
 */
export function padToFixedBoxes(value: string | undefined | null, boxCount: number): string[] {
  const count = Number.isFinite(boxCount) ? Math.max(0, Math.trunc(boxCount)) : 0;
  if (count === 0) return [];
  const normalized = (value ?? '').toString().trim().toUpperCase();
  const chars = Array.from(normalized).slice(0, count);
  while (chars.length < count) {
    chars.push('');
  }
  return chars;
}

/**
 * Menyusun tepat 6 baris teks kolom Usage untuk cetak voucher Payment Application.
 * Baris bawah otomatis menampilkan info bank (jika diisi dan nomor rekening belum tercantum di deskripsi)
 * dengan baris kosong pemisah jika ruang memungkinkan.
 */
export function buildUsagePrintLines(
  usageDescription: string,
  bankName?: string,
  bankAccountNo?: string,
  bankAccountHolder?: string
): string[] {
  const rawUsage = typeof usageDescription === 'string' ? usageDescription : '';
  const usageLines = rawUsage.split('\n').map((line) => line.replace(/\r/g, '').trimEnd());
  while (usageLines.length > 0 && usageLines[usageLines.length - 1].trim() === '') {
    usageLines.pop();
  }

  const trimmedBank = (bankName || '').trim();
  const trimmedAcct = (bankAccountNo || '').trim();
  const trimmedHolder = (bankAccountHolder || '').trim();

  const shouldAppendBank =
    Boolean(trimmedBank || trimmedAcct) &&
    (!trimmedAcct || !rawUsage.toLowerCase().includes(trimmedAcct.toLowerCase()));

  const bankLines: string[] = [];
  if (shouldAppendBank) {
    const bankLine1 = `${trimmedBank ? `${trimmedBank} : ` : ''}${trimmedAcct}`
      .replace(/:\s*$/, '')
      .trim();
    if (bankLine1) {
      bankLines.push(bankLine1);
    }
    if (trimmedHolder) {
      bankLines.push(`a/n ${trimmedHolder}`);
    }
  }

  const totalRows = 6;
  const maxUsageRows = totalRows - bankLines.length;
  const foldedUsage = [...usageLines];

  if (foldedUsage.length > maxUsageRows) {
    if (maxUsageRows <= 0) {
      foldedUsage.length = 0;
    } else {
      const keep = foldedUsage.slice(0, maxUsageRows - 1);
      const overflow = foldedUsage
        .slice(maxUsageRows - 1)
        .map((s) => s.trim())
        .filter(Boolean)
        .join(' ');
      keep.push(overflow);
      foldedUsage.splice(0, foldedUsage.length, ...keep);
    }
  }

  const result = ['', '', '', '', '', ''];
  for (let i = 0; i < Math.min(foldedUsage.length, maxUsageRows); i++) {
    result[i] = foldedUsage[i];
  }

  if (bankLines.length > 0) {
    const bankStartIdx = totalRows - bankLines.length;
    for (let i = 0; i < bankLines.length; i++) {
      result[bankStartIdx + i] = bankLines[i];
    }
  }

  return result;
}

export function getPaymentStatusMeta(status: PaymentApplicationStatus): {
  label: string;
  shortLabel: string;
  badgeClass: string;
} {
  switch (status) {
    case 'draft':
      return {
        label: 'Draf',
        shortLabel: 'Draf',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
      };
    case 'submitted':
      return {
        label: 'Diajukan',
        shortLabel: 'Diajukan',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
      };
    case 'verified':
      return {
        label: 'Terverifikasi Accounting',
        shortLabel: 'Verified',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
      };
    case 'approved':
      return {
        label: 'Disetujui Direktur',
        shortLabel: 'Approved',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      };
    case 'paid':
      return {
        label: 'Sudah Dibayar',
        shortLabel: 'Lunas',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'rejected':
      return {
        label: 'Ditolak',
        shortLabel: 'Ditolak',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
      };
    default:
      return {
        label: 'Diajukan',
        shortLabel: 'Diajukan',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
      };
  }
}

export function getPaymentTypeLabel(type: PaymentType): string {
  switch (type) {
    case 'cash':
      return 'Cash / Tunai';
    case 'cheque_giro':
      return 'Cheque / Giro';
    case 'letter_transfer':
      return 'Letter Transfer';
    case 'telegraphic_transfer':
      return 'Telegraphic Transfer (TT)';
    case 'others':
      return 'Lainnya';
    case 'unset':
    default:
      return 'Belum Ditentukan';
  }
}

/**
 * Menghasilkan ringkasan teks WhatsApp berbahasa Indonesia untuk pengajuan pembayaran.
 */
export function generatePaymentWhatsAppText(app: PaymentApplication): string {
  const statusMeta = getPaymentStatusMeta(app.status);
  const bankParts: string[] = [];
  if (app.bank_name) bankParts.push(app.bank_name);
  if (app.bank_account_no) bankParts.push(app.bank_account_no);
  const bankSummary =
    bankParts.length > 0
      ? `${bankParts.join(' - ')}${app.bank_account_holder ? ` (a/n ${app.bank_account_holder})` : ''}`
      : '-';

  const invoiceCount = Array.isArray(app.invoice_files) ? app.invoice_files.length : 0;
  const evidenceCount =
    Array.isArray(app.evidence_files) && app.evidence_files.length > 0
      ? app.evidence_files.length
      : app.number_of_evidences || 0;

  const usageClean = (app.usage_description || '-')
    .split('\n')
    .map((l) => l.replace(/\r/g, '').trim())
    .filter(Boolean)
    .join('\n  ');

  const lines = [
    '*PENGAJUAN PEMBAYARAN (PAYMENT APPLICATION)*',
    `No. Dokumen : ${app.document_no}`,
    `Tanggal     : ${app.application_date}`,
    `Perusahaan  : ${app.company_name}`,
    `Penerima    : ${app.payee_name}`,
    `Rekening    : ${bankSummary}`,
    `Nominal     : ${formatRupiahVoucher(app.payment_amount)}`,
    `Jenis Bayar : ${getPaymentTypeLabel(app.payment_type)}`,
    `Status      : ${statusMeta.label}`,
    `Keperluan   :\n  ${usageClean}`,
    `Lampiran    : ${invoiceCount} Invoice, ${evidenceCount} Evidence`,
    `Atasan      : ${app.superior_name || '-'}`,
    `Direktur    : ${app.payment_approved_by || '-'}${app.payment_approved_title ? ` (${app.payment_approved_title})` : ''}`,
  ];

  if (app.rejection_reason) {
    lines.push(`Catatan Penolakan : ${app.rejection_reason}`);
  }

  return lines.join('\n');
}
