'use client';

import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Plus,
  Download,
  Search,
  X,
  Printer,
  Copy,
  MessageSquare,
  Pencil,
  Trash2,
  Building2,
  Landmark,
  Paperclip,
  FileText,
  ArrowRight,
  Loader2,
  HardDrive,
  ShieldCheck,
  Wallet,
  Clock,
  CheckCircle2,
  BadgeCheck,
  ExternalLink,
  RotateCcw,
  Store,
  Power,
  AlertCircle,
} from 'lucide-react';
import type {
  PaymentApplication,
  PaymentApplicationStatus,
  PaymentAttachmentFile,
  PaymentVendor,
} from '@/types/payment';
import {
  formatRupiahVoucher,
  getPaymentStatusMeta,
  getPaymentTypeLabel,
} from '@/lib/payment-utils';
import { formatDateID } from '@/lib/utils';

interface AdminPaymentApplicationsTabProps {
  applications: PaymentApplication[];
  vendors: PaymentVendor[];
  isLoading: boolean;
  storageInfo?: {
    defaultProvider: 'supabase' | 'gdrive';
    gdriveReady: boolean;
    supabaseReady: boolean;
  };
  onCreateApplication: (presetVendor?: PaymentVendor) => void;
  onEditApplication: (app: PaymentApplication) => void;
  onDuplicateApplication: (app: PaymentApplication) => void;
  onDeleteApplication: (app: PaymentApplication) => void;
  onPrintApplication: (app: PaymentApplication) => void;
  onQuickStatusChange: (
    app: PaymentApplication,
    nextStatus: PaymentApplicationStatus
  ) => Promise<void>;
  onCopyWA: (app: PaymentApplication) => void;
  onExportCsv: (filteredApps: PaymentApplication[]) => void;
  onAddVendor: () => void;
  onEditVendor: (vendor: PaymentVendor) => void;
  onDeleteVendor: (vendor: PaymentVendor) => void;
  onToggleVendorActive: (vendor: PaymentVendor) => Promise<void>;
}

const MONTH_OPTIONS = [
  { value: 1, label: 'Januari' },
  { value: 2, label: 'Februari' },
  { value: 3, label: 'Maret' },
  { value: 4, label: 'April' },
  { value: 5, label: 'Mei' },
  { value: 6, label: 'Juni' },
  { value: 7, label: 'Juli' },
  { value: 8, label: 'Agustus' },
  { value: 9, label: 'September' },
  { value: 10, label: 'Oktober' },
  { value: 11, label: 'November' },
  { value: 12, label: 'Desember' },
] as const;

const YEAR_OPTIONS = ['2025', '2026', '2027'] as const;

const STATUS_FILTER_CHIPS: Array<{
  value: 'all' | PaymentApplicationStatus;
  label: string;
}> = [
  { value: 'all', label: 'Semua' },
  { value: 'draft', label: 'Draft' },
  { value: 'submitted', label: 'Diajukan' },
  { value: 'verified', label: 'Verifikasi' },
  { value: 'approved', label: 'Disetujui' },
  { value: 'paid', label: 'Lunas' },
  { value: 'rejected', label: 'Ditolak' },
];

const QUICK_WORKFLOW_MAP: Partial<
  Record<
    PaymentApplicationStatus,
    {
      nextStatus: PaymentApplicationStatus;
      label: string;
      buttonClass: string;
    }
  >
> = {
  draft: {
    nextStatus: 'submitted',
    label: 'Ajukan',
    buttonClass:
      'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/30',
  },
  submitted: {
    nextStatus: 'verified',
    label: 'Verifikasi',
    buttonClass:
      'bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border-sky-500/30',
  },
  verified: {
    nextStatus: 'approved',
    label: 'Approve',
    buttonClass:
      'bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border-indigo-500/30',
  },
  approved: {
    nextStatus: 'paid',
    label: 'Tandai Lunas',
    buttonClass:
      'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30',
  },
};

function getEffectiveAmount(app: PaymentApplication): number {
  return app.is_for_payment
    ? Number(app.payment_amount || 0)
    : Number(app.write_off_amount || 0);
}

function formatCompactDate(dateStr?: string | null): string {
  if (!dateStr) return '-';
  try {
    const trimmed = dateStr.trim();
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
      ? `${trimmed}T12:00:00+07:00`
      : trimmed;
    const date = new Date(normalized);
    if (Number.isNaN(date.getTime())) return dateStr;
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(date);
  } catch {
    return dateStr;
  }
}

function extractYearMonth(dateStr?: string | null): {
  year: string | null;
  month: number | null;
} {
  if (!dateStr) return { year: null, month: null };
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})/);
  if (!match) return { year: null, month: null };
  return { year: match[1], month: Number(match[2]) };
}

function formatBankCompact(
  bankName?: string,
  accountNo?: string,
  accountHolder?: string
): string {
  const name = (bankName || '').trim();
  const acct = (accountNo || '').trim();
  const holder = (accountHolder || '').trim();
  const base = [name, acct].filter(Boolean).join(' • ');
  if (!base && holder) return `a/n ${holder}`;
  return base;
}

function AttachmentPill({
  label,
  files,
  fallbackCount,
  onOpenList,
  icon,
  tone,
}: {
  label: string;
  files: PaymentAttachmentFile[];
  fallbackCount?: number;
  onOpenList: (title: string, files: PaymentAttachmentFile[]) => void;
  icon: React.ReactNode;
  tone: 'amber' | 'sky';
}) {
  const count = files.length > 0 ? files.length : fallbackCount || 0;
  const toneClasses =
    tone === 'amber'
      ? 'bg-amber-500/10 text-amber-300 border-amber-500/25 hover:bg-amber-500/20'
      : 'bg-sky-500/10 text-sky-300 border-sky-500/25 hover:bg-sky-500/20';

  if (count === 0) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-800 bg-slate-950/60 text-[10px] font-medium text-slate-500">
        {icon}
        <span>
          {label} (0)
        </span>
      </span>
    );
  }

  if (files.length === 1 && files[0].url) {
    return (
      <a
        href={files[0].url}
        target="_blank"
        rel="noopener noreferrer"
        title={`Buka ${files[0].name || label}`}
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold transition-colors ${toneClasses}`}
      >
        {icon}
        <span>
          {label} (1)
        </span>
        <ExternalLink className="w-2.5 h-2.5 opacity-75" />
      </a>
    );
  }

  if (files.length === 0) {
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${toneClasses} cursor-default opacity-80`}
        title="Jumlah lampiran fisik tercatat tanpa file digital"
      >
        {icon}
        <span>
          {label} ({count})
        </span>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpenList(label, files)}
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold transition-colors cursor-pointer ${toneClasses}`}
      title={`Lihat ${files.length} lampiran ${label}`}
    >
      {icon}
      <span>
        {label} ({count})
      </span>
      <ExternalLink className="w-2.5 h-2.5 opacity-75" />
    </button>
  );
}

function formatFileSize(bytes?: number): string | null {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AdminPaymentApplicationsTab({
  applications,
  vendors,
  isLoading,
  storageInfo,
  onCreateApplication,
  onEditApplication,
  onDuplicateApplication,
  onDeleteApplication,
  onPrintApplication,
  onQuickStatusChange,
  onCopyWA,
  onExportCsv,
  onAddVendor,
  onEditVendor,
  onDeleteVendor,
  onToggleVendorActive,
}: AdminPaymentApplicationsTabProps) {
  const [subTab, setSubTab] = useState<'applications' | 'vendors'>('applications');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMonth, setSelectedMonth] = useState<'all' | number>('all');
  const [selectedYear, setSelectedYear] = useState<'all' | string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentApplicationStatus>('all');
  const [vendorSearchQuery, setVendorSearchQuery] = useState('');
  const [updatingAppId, setUpdatingAppId] = useState<string | null>(null);
  const [togglingVendorId, setTogglingVendorId] = useState<string | null>(null);
  const [activeAttachments, setActiveAttachments] = useState<{
    documentNo: string;
    label: string;
    files: PaymentAttachmentFile[];
  } | null>(null);

  const periodFilteredApps = useMemo(() => {
    return applications.filter((app) => {
      const { year, month } = extractYearMonth(app.application_date);
      if (selectedYear !== 'all' && year !== selectedYear) return false;
      if (selectedMonth !== 'all' && month !== selectedMonth) return false;
      return true;
    });
  }, [applications, selectedMonth, selectedYear]);

  const kpiStats = useMemo(() => {
    let totalAmount = 0;
    let totalCount = 0;
    let pendingAmount = 0;
    let pendingCount = 0;
    let approvedAmount = 0;
    let approvedCount = 0;
    let paidAmount = 0;
    let paidCount = 0;

    for (const app of periodFilteredApps) {
      const amount = getEffectiveAmount(app);
      totalAmount += amount;
      totalCount += 1;

      if (app.status === 'submitted' || app.status === 'verified') {
        pendingAmount += amount;
        pendingCount += 1;
      } else if (app.status === 'approved') {
        approvedAmount += amount;
        approvedCount += 1;
      } else if (app.status === 'paid') {
        paidAmount += amount;
        paidCount += 1;
      }
    }

    return {
      totalAmount,
      totalCount,
      pendingAmount,
      pendingCount,
      approvedAmount,
      approvedCount,
      paidAmount,
      paidCount,
    };
  }, [periodFilteredApps]);

  const statusCounts = useMemo(() => {
    const counts: Record<'all' | PaymentApplicationStatus, number> = {
      all: periodFilteredApps.length,
      draft: 0,
      submitted: 0,
      verified: 0,
      approved: 0,
      paid: 0,
      rejected: 0,
    };
    for (const app of periodFilteredApps) {
      if (app.status in counts) {
        counts[app.status] += 1;
      }
    }
    return counts;
  }, [periodFilteredApps]);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return periodFilteredApps.filter((app) => {
      if (statusFilter !== 'all' && app.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (app.document_no || '').toLowerCase().includes(q) ||
        (app.company_name || '').toLowerCase().includes(q) ||
        (app.payee_name || '').toLowerCase().includes(q) ||
        (app.usage_description || '').toLowerCase().includes(q) ||
        (app.bank_account_no || '').toLowerCase().includes(q)
      );
    });
  }, [periodFilteredApps, statusFilter, searchQuery]);

  const filteredVendors = useMemo(() => {
    const q = vendorSearchQuery.trim().toLowerCase();
    if (!q) return vendors;
    return vendors.filter((vendor) => {
      return (
        (vendor.company_name || '').toLowerCase().includes(q) ||
        (vendor.payee_name || '').toLowerCase().includes(q) ||
        (vendor.bank_account_no || '').toLowerCase().includes(q) ||
        (vendor.bank_name || '').toLowerCase().includes(q)
      );
    });
  }, [vendors, vendorSearchQuery]);

  const hasActiveAppFilters =
    searchQuery.trim().length > 0 ||
    selectedMonth !== 'all' ||
    selectedYear !== 'all' ||
    statusFilter !== 'all';

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedMonth('all');
    setSelectedYear('all');
    setStatusFilter('all');
  };

  const handleQuickStatusClick = async (
    app: PaymentApplication,
    nextStatus: PaymentApplicationStatus
  ) => {
    if (updatingAppId) return;
    setUpdatingAppId(app.id);
    try {
      await onQuickStatusChange(app, nextStatus);
    } finally {
      setUpdatingAppId(null);
    }
  };

  const handleToggleVendorClick = async (vendor: PaymentVendor) => {
    if (togglingVendorId) return;
    setTogglingVendorId(vendor.id);
    try {
      await onToggleVendorActive(vendor);
    } finally {
      setTogglingVendorId(null);
    }
  };

  const defaultProviderLabel =
    storageInfo?.defaultProvider === 'gdrive'
      ? 'Google Drive (Default)'
      : 'Supabase Storage (Default)';

  const showGdriveReadyAddon =
    storageInfo?.defaultProvider !== 'gdrive' && Boolean(storageInfo?.gdriveReady);

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="p-5 lg:p-6 rounded-2xl bg-slate-900/90 border border-amber-500/20 shadow-sm relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-500">
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Modul Keuangan & Voucher Pembayaran</span>
              </div>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                <ShieldCheck className="w-3 h-3" />
                <span>Khusus Admin</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-slate-950/80 text-slate-300 border border-slate-700/80">
                <HardDrive className="w-3 h-3 text-slate-400" />
                <span>{defaultProviderLabel}</span>
                {showGdriveReadyAddon && (
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold border-l border-slate-700 pl-1.5 ml-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <span>+ GDrive Aktif</span>
                  </span>
                )}
              </span>
            </div>

            <h2 className="text-lg lg:text-xl font-black text-white tracking-tight">
              Payment Application (Permohonan Pembayaran)
            </h2>
            <p className="text-xs text-slate-400 max-w-2xl">
              Kelola voucher permohonan pembayaran, lampiran invoice &amp; bukti, serta master vendor untuk administrasi keuangan Yayasan Guang Ji &amp; Proyek Sekolah Guang Ming Pusat.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => onExportCsv(filteredApps)}
              disabled={filteredApps.length === 0}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-2 transition-all cursor-pointer"
              title="Export data sesuai filter aktif ke CSV"
            >
              <Download className="w-4 h-4 text-amber-400" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => onCreateApplication()}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-extrabold flex items-center gap-2 shadow-md shadow-amber-500/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Payment Application</span>
            </button>
          </div>
        </div>

        {/* Sub-Tab Selector Pills */}
        <div className="mt-6 flex items-center gap-2 p-1.5 rounded-xl bg-slate-950/80 border border-slate-800 w-fit overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSubTab('applications')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              subTab === 'applications'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Daftar Permohonan ({applications.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('vendors')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              subTab === 'vendors'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Store className="w-4 h-4" />
            <span>Master Vendor ({vendors.length})</span>
          </button>
        </div>
      </div>

      {/* ====================================================== */}
      {/* SUB-TAB 1: DAFTAR PERMOHONAN */}
      {/* ====================================================== */}
      {subTab === 'applications' && (
        <div className="space-y-5">
          {/* 4 Financial KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 lg:gap-4">
            <div className="p-4 rounded-2xl bg-slate-900/90 border border-amber-500/20 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400 text-xs font-medium">
                  Total Nilai Pengajuan
                </span>
                <Wallet className="w-4 h-4 text-amber-400 shrink-0" />
              </div>
              <div className="text-lg lg:text-xl font-black text-white font-mono tabular-nums mt-1.5 truncate">
                {formatRupiahVoucher(kpiStats.totalAmount)}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
                {kpiStats.totalCount} pengajuan
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900/90 border border-sky-500/20 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400 text-xs font-medium">
                  Menunggu Verifikasi / Approval
                </span>
                <Clock className="w-4 h-4 text-sky-400 shrink-0" />
              </div>
              <div className="text-lg lg:text-xl font-black text-sky-300 font-mono tabular-nums mt-1.5 truncate">
                {formatRupiahVoucher(kpiStats.pendingAmount)}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
                {kpiStats.pendingCount} pengajuan (Diajukan &amp; Verifikasi)
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900/90 border border-indigo-500/20 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400 text-xs font-medium">
                  Disetujui Siap Bayar
                </span>
                <BadgeCheck className="w-4 h-4 text-indigo-400 shrink-0" />
              </div>
              <div className="text-lg lg:text-xl font-black text-indigo-300 font-mono tabular-nums mt-1.5 truncate">
                {formatRupiahVoucher(kpiStats.approvedAmount)}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
                {kpiStats.approvedCount} pengajuan siap transfer
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900/90 border border-emerald-500/20 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400 text-xs font-medium">
                  Sudah Dibayar (Lunas)
                </span>
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              </div>
              <div className="text-lg lg:text-xl font-black text-emerald-400 font-mono tabular-nums mt-1.5 truncate">
                {formatRupiahVoucher(kpiStats.paidAmount)}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
                {kpiStats.paidCount} pengajuan selesai
              </div>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3.5">
            <div className="flex flex-col lg:flex-row lg:items-center gap-3">
              {/* Search */}
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari no. dokumen, perusahaan, penerima, keperluan, atau no. rekening..."
                  className="w-full pl-10 pr-9 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Hapus pencarian"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Period Filters */}
              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <select
                  value={selectedMonth}
                  onChange={(e) =>
                    setSelectedMonth(
                      e.target.value === 'all' ? 'all' : Number(e.target.value)
                    )
                  }
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500/40 cursor-pointer"
                  aria-label="Filter bulan"
                >
                  <option value="all">Semua Bulan</option>
                  {MONTH_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 font-semibold font-mono focus:outline-none focus:ring-2 focus:ring-amber-500/40 cursor-pointer"
                  aria-label="Filter tahun"
                >
                  <option value="all">Semua Tahun</option>
                  {YEAR_OPTIONS.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>

                {hasActiveAppFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="Reset semua filter"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>

            {/* Status Filter Chips */}
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
              {STATUS_FILTER_CHIPS.map((chip) => {
                const isActive = statusFilter === chip.value;
                return (
                  <button
                    key={chip.value}
                    type="button"
                    onClick={() => setStatusFilter(chip.value)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-all whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm'
                        : 'bg-slate-950/70 text-slate-300 border-slate-800 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    <span>{chip.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums leading-none ${
                        isActive
                          ? 'bg-slate-950/20 text-slate-950'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {statusCounts[chip.value]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Responsive Data Table */}
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 overflow-hidden shadow-sm">
            {isLoading && applications.length === 0 ? (
              <div className="p-12 flex flex-col items-center justify-center gap-3 text-slate-400">
                <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
                <p className="text-xs font-semibold">
                  Memuat daftar Payment Application...
                </p>
              </div>
            ) : filteredApps.length === 0 ? (
              <div className="p-12 flex flex-col items-center justify-center text-center">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mb-3">
                  <FileSpreadsheet className="w-6 h-6 text-amber-400" />
                </div>
                <h3 className="text-sm font-bold text-white">
                  {applications.length === 0
                    ? 'Belum ada Payment Application'
                    : 'Tidak ada data yang cocok dengan filter'}
                </h3>
                <p className="text-xs text-slate-400 mt-1 max-w-md">
                  {applications.length === 0
                    ? 'Mulai buat permohonan pembayaran pertama untuk Proyek Sekolah Guang Ming Pusat agar pencetakan voucher A4 dan pelacakan approval lebih rapi.'
                    : 'Coba ubah kata kunci pencarian, periode bulan/tahun, atau chip status yang dipilih.'}
                </p>
                <div className="mt-5 flex items-center gap-2.5 flex-wrap justify-center">
                  {hasActiveAppFilters && applications.length > 0 && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Filter</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onCreateApplication()}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-extrabold flex items-center gap-2 shadow-md shadow-amber-500/20 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>
                      {applications.length === 0
                        ? 'Buat Payment Application Pertama'
                        : 'Buat Payment Application'}
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1040px] text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-950/80 border-b border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <th className="py-3.5 px-4">No. Dokumen &amp; Tanggal</th>
                      <th className="py-3.5 px-4">Perusahaan &amp; Penerima</th>
                      <th className="py-3.5 px-4">Keperluan &amp; Lampiran</th>
                      <th className="py-3.5 px-4 text-right">Jumlah</th>
                      <th className="py-3.5 px-4">Status &amp; Pejabat</th>
                      <th className="py-3.5 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 text-xs">
                    {filteredApps.map((app) => {
                      const statusMeta = getPaymentStatusMeta(app.status);
                      const workflowAction = QUICK_WORKFLOW_MAP[app.status];
                      const effectiveAmount = getEffectiveAmount(app);
                      const invoiceFiles = Array.isArray(app.invoice_files)
                        ? app.invoice_files
                        : [];
                      const evidenceFiles = Array.isArray(app.evidence_files)
                        ? app.evidence_files
                        : [];
                      const bankSummary = formatBankCompact(
                        app.bank_name,
                        app.bank_account_no,
                        app.bank_account_holder
                      );
                      const isUpdatingRow = updatingAppId === app.id;

                      return (
                        <tr
                          key={app.id}
                          className="hover:bg-slate-800/40 transition-colors align-top"
                        >
                          {/* No. Dokumen & Tanggal */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-white text-xs tracking-tight">
                                {app.document_no}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-mono text-slate-300">
                                Rev {app.revision ?? 0}
                              </span>
                            </div>
                            <div
                              className="text-[11px] text-slate-400 mt-1"
                              title={formatDateID(app.application_date)}
                            >
                              {formatCompactDate(app.application_date)}
                            </div>
                            {app.project_no && (
                              <div className="text-[10px] text-slate-500 mt-0.5 font-mono">
                                Proj: {app.project_no}
                              </div>
                            )}
                          </td>

                          {/* Perusahaan & Penerima */}
                          <td className="py-3.5 px-4 max-w-[230px]">
                            <div className="font-bold text-slate-100 leading-snug truncate" title={app.company_name}>
                              {app.company_name}
                            </div>
                            <div className="text-[11px] text-slate-300 mt-0.5 truncate" title={app.payee_name}>
                              {app.payee_name}
                            </div>
                            {bankSummary && (
                              <div
                                className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-300 max-w-full"
                                title={
                                  app.bank_account_holder
                                    ? `${bankSummary} (a/n ${app.bank_account_holder})`
                                    : bankSummary
                                }
                              >
                                <Landmark className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                                <span className="truncate">{bankSummary}</span>
                              </div>
                            )}
                          </td>

                          {/* Keperluan & Lampiran */}
                          <td className="py-3.5 px-4 max-w-[270px]">
                            <p
                              className="text-[11px] text-slate-300 line-clamp-2 leading-relaxed whitespace-pre-line"
                              title={app.usage_description}
                            >
                              {app.usage_description || '-'}
                            </p>
                            <div className="flex items-center gap-1.5 flex-wrap mt-2">
                              <AttachmentPill
                                label="Invoice"
                                files={invoiceFiles}
                                onOpenList={(label, files) =>
                                  setActiveAttachments({
                                    documentNo: app.document_no,
                                    label,
                                    files,
                                  })
                                }
                                icon={<FileText className="w-2.5 h-2.5" />}
                                tone="amber"
                              />
                              <AttachmentPill
                                label="Bukti"
                                files={evidenceFiles}
                                fallbackCount={app.number_of_evidences}
                                onOpenList={(label, files) =>
                                  setActiveAttachments({
                                    documentNo: app.document_no,
                                    label,
                                    files,
                                  })
                                }
                                icon={<Paperclip className="w-2.5 h-2.5" />}
                                tone="sky"
                              />
                            </div>
                          </td>

                          {/* Jumlah */}
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="font-mono font-bold text-amber-400 tabular-nums text-[13px]">
                              {formatRupiahVoucher(effectiveAmount)}
                            </div>
                            {app.is_write_off_advance && (
                              <div className="text-[10px] text-indigo-300 mt-1 font-medium">
                                Write-off{app.advance_no ? ` (${app.advance_no})` : ' Advance'}
                                {app.is_for_payment && app.write_off_amount > 0 && (
                                  <span className="block font-mono tabular-nums text-indigo-400/90">
                                    {formatRupiahVoucher(app.write_off_amount)}
                                  </span>
                                )}
                              </div>
                            )}
                            {app.payment_type && app.payment_type !== 'unset' && (
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                {getPaymentTypeLabel(app.payment_type)}
                              </div>
                            )}
                          </td>

                          {/* Status & Pejabat */}
                          <td className="py-3.5 px-4 max-w-[180px]">
                            <span
                              title={statusMeta.label}
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.shortLabel}
                            </span>
                            <div className="mt-1.5 space-y-0.5 text-[10px] text-slate-400 leading-tight">
                              <div className="truncate" title={`Superior: ${app.superior_name || '-'}`}>
                                <span className="text-slate-500">Sup:</span>{' '}
                                <span className="text-slate-300">
                                  {app.superior_name || '-'}
                                </span>
                              </div>
                              <div className="truncate" title={`Direktur: ${app.payment_approved_by || '-'}`}>
                                <span className="text-slate-500">Dir:</span>{' '}
                                <span className="text-slate-300">
                                  {app.payment_approved_by || '-'}
                                </span>
                              </div>
                            </div>
                            {app.status === 'rejected' && app.rejection_reason && (
                              <div
                                className="mt-1 inline-flex items-center gap-1 text-[10px] text-rose-400 max-w-full"
                                title={app.rejection_reason}
                              >
                                <AlertCircle className="w-3 h-3 shrink-0" />
                                <span className="truncate">{app.rejection_reason}</span>
                              </div>
                            )}
                          </td>

                          {/* Aksi */}
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="flex flex-col items-end gap-2">
                              {workflowAction && (
                                <button
                                  type="button"
                                  disabled={isUpdatingRow}
                                  onClick={() =>
                                    handleQuickStatusClick(
                                      app,
                                      workflowAction.nextStatus
                                    )
                                  }
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${workflowAction.buttonClass}`}
                                >
                                  {isUpdatingRow ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <ArrowRight className="w-3 h-3" />
                                  )}
                                  <span>{workflowAction.label}</span>
                                </button>
                              )}

                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => onPrintApplication(app)}
                                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 text-[10px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                  title="Cetak Voucher A4 / PDF"
                                >
                                  <Printer className="w-3 h-3" />
                                  <span>Cetak A4</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDuplicateApplication(app)}
                                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors cursor-pointer"
                                  title="Duplikat"
                                  aria-label="Duplikat Payment Application"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onCopyWA(app)}
                                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-emerald-500/20 text-emerald-400 border border-slate-700 hover:border-emerald-500/30 transition-colors cursor-pointer"
                                  title="Salin WA"
                                  aria-label="Salin ringkasan WhatsApp"
                                >
                                  <MessageSquare className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onEditApplication(app)}
                                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 hover:text-sky-200 border border-slate-700 transition-colors cursor-pointer"
                                  title="Edit"
                                  aria-label="Edit Payment Application"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteApplication(app)}
                                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-rose-400 border border-slate-700 hover:border-rose-500/30 transition-colors cursor-pointer"
                                  title="Hapus"
                                  aria-label="Hapus Payment Application"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {filteredApps.length > 0 && (
              <div className="px-4 py-2.5 bg-slate-950/60 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  Menampilkan{' '}
                  <strong className="text-white font-mono tabular-nums">
                    {filteredApps.length}
                  </strong>{' '}
                  dari{' '}
                  <strong className="text-white font-mono tabular-nums">
                    {applications.length}
                  </strong>{' '}
                  permohonan pembayaran
                </span>
                <span className="font-mono tabular-nums text-amber-400 font-semibold">
                  Subtotal Filter:{' '}
                  {formatRupiahVoucher(
                    filteredApps.reduce(
                      (sum, app) => sum + getEffectiveAmount(app),
                      0
                    )
                  )}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================== */}
      {/* SUB-TAB 2: MASTER VENDOR */}
      {/* ====================================================== */}
      {subTab === 'vendors' && (
        <div className="space-y-5">
          {/* Vendor Toolbar */}
          <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-xl">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={vendorSearchQuery}
                onChange={(e) => setVendorSearchQuery(e.target.value)}
                placeholder="Cari perusahaan, penerima, nama bank, atau no. rekening..."
                className="w-full pl-10 pr-9 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
              {vendorSearchQuery && (
                <button
                  type="button"
                  onClick={() => setVendorSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Hapus pencarian vendor"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onAddVendor}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 transition-all cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Master Vendor</span>
            </button>
          </div>

          {/* Vendor Cards Grid */}
          {isLoading && vendors.length === 0 ? (
            <div className="p-12 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col items-center justify-center gap-3 text-slate-400">
              <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
              <p className="text-xs font-semibold">Memuat Master Vendor...</p>
            </div>
          ) : filteredVendors.length === 0 ? (
            <div className="p-12 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col items-center justify-center text-center">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mb-3">
                <Building2 className="w-6 h-6 text-amber-400" />
              </div>
              <h3 className="text-sm font-bold text-white">
                {vendors.length === 0
                  ? 'Belum ada Master Vendor'
                  : 'Vendor tidak ditemukan'}
              </h3>
              <p className="text-xs text-slate-400 mt-1 max-w-md">
                {vendors.length === 0
                  ? 'Simpan data rekening, penerima, dan deskripsi default supplier atau kontraktor agar pembuatan Payment Application cukup 1 klik.'
                  : 'Ubah kata kunci pencarian untuk menemukan vendor yang Anda cari.'}
              </p>
              <button
                type="button"
                onClick={onAddVendor}
                className="mt-5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-extrabold flex items-center gap-2 shadow-md shadow-amber-500/20 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Master Vendor</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredVendors.map((vendor) => {
                const isToggling = togglingVendorId === vendor.id;
                const bankDisplay = [
                  vendor.bank_name ? `${vendor.bank_name} : ` : '',
                  vendor.bank_account_no || '',
                ]
                  .join('')
                  .replace(/:\s*$/, '')
                  .trim();

                return (
                  <div
                    key={vendor.id}
                    className={`flex flex-col rounded-2xl bg-slate-900/90 border transition-all overflow-hidden ${
                      vendor.is_active
                        ? 'border-slate-800 hover:border-amber-500/35'
                        : 'border-slate-800/70 opacity-75'
                    }`}
                  >
                    {/* Card Header */}
                    <div className="p-4 pb-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3
                            className="text-sm font-black text-white leading-snug truncate"
                            title={vendor.company_name}
                          >
                            {vendor.company_name}
                          </h3>
                          {vendor.company_code && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-mono font-bold text-amber-300 shrink-0">
                              {vendor.company_code}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 flex-wrap mt-1 text-[11px] text-slate-300">
                          <span className="font-semibold truncate">
                            {vendor.payee_name}
                          </span>
                          {vendor.payee_id_no && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-400">
                              ID: {vendor.payee_id_no}
                            </span>
                          )}
                          {vendor.payee_ext_no && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-400">
                              Ext: {vendor.payee_ext_no}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isToggling}
                        onClick={() => handleToggleVendorClick(vendor)}
                        title={
                          vendor.is_active
                            ? 'Klik untuk nonaktifkan vendor'
                            : 'Klik untuk aktifkan vendor'
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[10px] font-bold shrink-0 transition-colors cursor-pointer disabled:opacity-60 ${
                          vendor.is_active
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                            : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700 hover:text-slate-200'
                        }`}
                      >
                        {isToggling ? (
                          <Loader2 className="w-2.5 h-2.5 animate-spin" />
                        ) : (
                          <Power className="w-2.5 h-2.5" />
                        )}
                        <span>{vendor.is_active ? 'Aktif' : 'Nonaktif'}</span>
                      </button>
                    </div>

                    {/* Card Body */}
                    <div className="px-4 pb-4 space-y-2.5 flex-1">
                      {(bankDisplay || vendor.bank_account_holder) && (
                        <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800/90 flex items-start gap-2">
                          <Landmark className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                          <div className="min-w-0 text-[11px] leading-snug">
                            <div className="font-mono font-semibold text-slate-200 break-all">
                              {bankDisplay || '-'}
                              {vendor.bank_account_holder
                                ? ` — a/n ${vendor.bank_account_holder}`
                                : ''}
                            </div>
                          </div>
                        </div>
                      )}

                      {(vendor.default_cost_center_code ||
                        vendor.default_project_no ||
                        (vendor.default_amount && vendor.default_amount > 0)) && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {vendor.default_cost_center_code && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-[10px] text-slate-300 font-mono">
                              CC: {vendor.default_cost_center_code}
                            </span>
                          )}
                          {vendor.default_project_no && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-[10px] text-slate-300 font-mono">
                              Proj: {vendor.default_project_no}
                            </span>
                          )}
                          {typeof vendor.default_amount === 'number' &&
                            vendor.default_amount > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-[10px] text-amber-300 font-mono font-bold tabular-nums">
                                Default: {formatRupiahVoucher(vendor.default_amount)}
                              </span>
                            )}
                        </div>
                      )}

                      {vendor.default_usage && (
                        <p
                          className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed whitespace-pre-line"
                          title={vendor.default_usage}
                        >
                          {vendor.default_usage}
                        </p>
                      )}
                    </div>

                    {/* Card Footer Actions */}
                    <div className="px-4 py-3 bg-slate-950/60 border-t border-slate-800 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onCreateApplication(vendor)}
                        className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Buat PA</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onEditVendor(vendor)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteVendor(vendor)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-rose-400 border border-slate-700 hover:border-rose-500/30 transition-colors cursor-pointer"
                          title="Hapus Vendor"
                          aria-label={`Hapus vendor ${vendor.company_name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Multi-Attachment Viewer Dialog */}
      {activeAttachments && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4"
          onClick={() => setActiveAttachments(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Lampiran ${activeAttachments.label}`}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white">
                  Lampiran {activeAttachments.label} ({activeAttachments.files.length})
                </h3>
                <p className="text-[11px] text-amber-400 font-mono truncate">
                  {activeAttachments.documentNo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveAttachments(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                aria-label="Tutup dialog lampiran"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 space-y-1.5 max-h-80 overflow-y-auto">
              {activeAttachments.files.map((file) => {
                const sizeLabel = formatFileSize(file.size_bytes);
                return (
                  <a
                    key={file.id}
                    href={file.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-950/70 hover:bg-slate-800 border border-slate-800 hover:border-amber-500/30 transition-colors"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <FileText className="w-4 h-4 text-amber-400 shrink-0" />
                      <div className="min-w-0">
                        <div
                          className="text-xs font-semibold text-slate-100 truncate"
                          title={file.name}
                        >
                          {file.name}
                        </div>
                        <div className="text-[10px] text-slate-400 flex items-center gap-2">
                          <span className="uppercase">{file.provider}</span>
                          {sizeLabel && <span>• {sizeLabel}</span>}
                        </div>
                      </div>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
