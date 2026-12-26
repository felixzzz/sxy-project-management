'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  Cloud,
  ExternalLink,
  FileText,
  Landmark,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_PAYMENT_APPROVER_NAME,
  DEFAULT_PAYMENT_APPROVER_TITLE,
  DEFAULT_SUPERIOR_NAME,
  type PaymentApplication,
  type PaymentApplicationStatus,
  type PaymentAttachmentFile,
  type PaymentStorageProvider,
  type PaymentType,
  type PaymentVendor,
} from '@/types/payment';
import {
  buildUsagePrintLines,
  cleanApplicantDisplayName,
  formatRupiahVoucher,
  generatePaymentDocumentNo,
} from '@/lib/payment-utils';
import { toWIBDateString } from '@/lib/utils';

interface PaymentApplicationModalProps {
  mode: 'create' | 'edit' | 'duplicate' | null;
  initialApplication: PaymentApplication | null;
  deletingApplication: PaymentApplication | null;
  vendors: PaymentVendor[];
  existingDocNos: string[];
  currentAdminName: string;
  storageInfo?: {
    defaultProvider: 'supabase' | 'gdrive';
    gdriveReady: boolean;
    supabaseReady: boolean;
  };
  onClose: () => void;
  onCloseDelete: () => void;
  onSubmitForm: (formData: FormData, isEdit: boolean) => Promise<void>;
  onConfirmDelete: (app: PaymentApplication) => Promise<void>;
  onOpenAddVendor?: () => void;
}

const ACCEPTED_FILE_TYPES = 'application/pdf,image/jpeg,image/png,image/webp';

const PAYMENT_TYPE_OPTIONS: { value: PaymentType; label: string }[] = [
  { value: 'unset', label: 'Belum dipilih (kosong di form)' },
  { value: 'cash', label: 'Tunai / Cash' },
  { value: 'cheque_giro', label: 'Cek / Bilyet Giro' },
  { value: 'letter_transfer', label: 'Letter Transfer' },
  { value: 'telegraphic_transfer', label: 'Telegraphic Transfer' },
  { value: 'others', label: 'Lain-lain' },
];

const STATUS_OPTIONS: { value: PaymentApplicationStatus; label: string }[] = [
  { value: 'draft', label: 'Draf (Draft)' },
  { value: 'submitted', label: 'Diajukan (Submitted)' },
  { value: 'verified', label: 'Terverifikasi Accounting (Verified)' },
  { value: 'approved', label: 'Disetujui Direktur (Approved)' },
  { value: 'paid', label: 'Sudah Dibayar (Paid / Lunas)' },
  { value: 'rejected', label: 'Ditolak (Rejected)' },
];

const inputClass =
  'w-full text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500/40 transition-colors';
const labelClass = 'block text-xs font-medium text-slate-300 mb-1';
const sectionHeaderClass =
  'flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider';

function createLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function formatFileSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getProviderBadge(provider: PaymentStorageProvider): {
  label: string;
  className: string;
} {
  switch (provider) {
    case 'supabase':
      return {
        label: 'Supabase',
        className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      };
    case 'gdrive':
      return {
        label: 'GDrive',
        className: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
      };
    case 'gdrive_link':
      return {
        label: 'Link',
        className: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      };
    case 'mock':
    default:
      return {
        label: 'Mock',
        className: 'bg-slate-700/60 text-slate-300 border-slate-600/50',
      };
  }
}

interface AttachmentBoxProps {
  category: 'invoice' | 'evidence';
  title: string;
  subtitle: string;
  existingFiles: PaymentAttachmentFile[];
  queuedFiles: File[];
  onAddQueuedFiles: (files: File[]) => void;
  onRemoveQueuedFile: (index: number) => void;
  onRemoveExistingFile: (id: string) => void;
  onAddGDriveLink: (name: string, url: string) => string | null;
  accent: 'amber' | 'emerald';
  extraHeaderControl?: React.ReactNode;
}

function AttachmentBox({
  category,
  title,
  subtitle,
  existingFiles,
  queuedFiles,
  onAddQueuedFiles,
  onRemoveQueuedFile,
  onRemoveExistingFile,
  onAddGDriveLink,
  accent,
  extraHeaderControl,
}: AttachmentBoxProps) {
  const [showLinkForm, setShowLinkForm] = useState<boolean>(false);
  const [linkName, setLinkName] = useState<string>('');
  const [linkUrl, setLinkUrl] = useState<string>('');
  const [linkError, setLinkError] = useState<string | null>(null);

  const fileInputId = `pa-upload-${category}`;
  const totalCount = existingFiles.length + queuedFiles.length;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files ? Array.from(e.target.files) : [];
    if (selected.length > 0) {
      onAddQueuedFiles(selected);
    }
    e.target.value = '';
  };

  const handleSaveLink = () => {
    const err = onAddGDriveLink(linkName, linkUrl);
    if (err) {
      setLinkError(err);
      return;
    }
    setLinkError(null);
    setLinkName('');
    setLinkUrl('');
    setShowLinkForm(false);
  };

  const accentBorder =
    accent === 'amber' ? 'border-amber-500/20 hover:border-amber-500/35' : 'border-emerald-500/20 hover:border-emerald-500/35';
  const accentText = accent === 'amber' ? 'text-amber-400' : 'text-emerald-400';
  const accentBtn =
    accent === 'amber'
      ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/30'
      : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/30';

  return (
    <div className={`rounded-2xl bg-slate-950/70 border ${accentBorder} p-4 space-y-3 transition-colors`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h4 className={`text-xs font-bold ${accentText}`}>{title}</h4>
            <span className="px-1.5 py-0.5 rounded-md bg-slate-800 text-slate-300 text-[10px] font-mono">
              {totalCount}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">{subtitle}</p>
        </div>
        {extraHeaderControl}
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        <label
          htmlFor={fileInputId}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer transition-colors ${accentBtn}`}
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Upload PDF / Gambar</span>
          <input
            id={fileInputId}
            type="file"
            multiple
            accept={ACCEPTED_FILE_TYPES}
            onChange={handleFileChange}
            className="hidden"
          />
        </label>

        <button
          type="button"
          onClick={() => {
            setShowLinkForm((prev) => !prev);
            setLinkError(null);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 text-[11px] font-semibold cursor-pointer transition-colors"
        >
          <Link2 className="w-3.5 h-3.5" />
          <span>+ Link Google Drive</span>
        </button>
      </div>

      {/* Inline Manual GDrive Link Form */}
      {showLinkForm && (
        <div className="p-3 rounded-xl bg-slate-900 border border-slate-700/80 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              placeholder={
                category === 'invoice'
                  ? 'Nama dokumen (mis. Invoice #123)'
                  : 'Nama bukti (mis. Slip Transfer Mandiri)'
              }
              value={linkName}
              onChange={(e) => setLinkName(e.target.value)}
              className={inputClass}
            />
            <input
              type="url"
              placeholder="https://drive.google.com/file/d/..."
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              className={inputClass}
            />
          </div>
          {linkError && (
            <p className="text-[11px] text-rose-400 flex items-center gap-1">
              <AlertCircle className="w-3 h-3 shrink-0" />
              <span>{linkError}</span>
            </p>
          )}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowLinkForm(false);
                setLinkError(null);
              }}
              className="px-2.5 py-1 rounded-lg text-[11px] text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSaveLink}
              className="px-3 py-1 rounded-lg text-[11px] font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer"
            >
              Tambahkan Link
            </button>
          </div>
        </div>
      )}

      {/* File List */}
      {existingFiles.length === 0 && queuedFiles.length === 0 ? (
        <div className="py-3 px-3 rounded-xl border border-dashed border-slate-800 text-center text-[11px] text-slate-500">
          Belum ada lampiran. Format didukung: PDF, JPG, PNG, WebP atau tautan Google Drive.
        </div>
      ) : (
        <ul className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
          {existingFiles.map((file) => {
            const badge = getProviderBadge(file.provider);
            return (
              <li
                key={file.id}
                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-slate-200 truncate">{file.name}</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      {file.size_bytes ? (
                        <span className="text-[10px] text-slate-500 font-mono">
                          {formatFileSize(file.size_bytes)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {file.url && (
                    <a
                      href={file.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Buka lampiran"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-slate-800 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemoveExistingFile(file.id)}
                    title="Hapus lampiran"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            );
          })}

          {queuedFiles.map((file, idx) => (
            <li
              key={`queued-${category}-${idx}-${file.name}-${file.size}`}
              className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-900/80 border border-amber-500/25 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Upload className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-amber-100 truncate">{file.name}</p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase bg-amber-500/20 text-amber-300 border-amber-500/35">
                      Baru
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {formatFileSize(file.size)}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onRemoveQueuedFile(idx)}
                title="Batalkan file"
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface PaymentApplicationFormInnerProps {
  mode: 'create' | 'edit' | 'duplicate';
  initialApplication: PaymentApplication | null;
  vendors: PaymentVendor[];
  existingDocNos: string[];
  currentAdminName: string;
  storageInfo?: {
    defaultProvider: 'supabase' | 'gdrive';
    gdriveReady: boolean;
    supabaseReady: boolean;
  };
  onClose: () => void;
  onSubmitForm: (formData: FormData, isEdit: boolean) => Promise<void>;
  onOpenAddVendor?: () => void;
}

function PaymentApplicationFormInner({
  mode,
  initialApplication,
  vendors,
  existingDocNos,
  currentAdminName,
  storageInfo,
  onClose,
  onSubmitForm,
  onOpenAddVendor,
}: PaymentApplicationFormInnerProps) {
  const isEdit = mode === 'edit';
  const isDuplicate = mode === 'duplicate';
  const todayWIB = toWIBDateString(new Date()) || new Date().toISOString().slice(0, 10);

  const initialAppDate = isEdit
    ? initialApplication?.application_date || todayWIB
    : isDuplicate
    ? todayWIB
    : initialApplication?.application_date || todayWIB;

  const initialDocNo = isEdit
    ? initialApplication?.document_no || generatePaymentDocumentNo(initialAppDate, existingDocNos)
    : generatePaymentDocumentNo(initialAppDate, existingDocNos);

  const activeVendors = useMemo(
    () => vendors.filter((v) => v.is_active),
    [vendors]
  );

  // Vendor Quick-Picker state
  const [vendorSearch, setVendorSearch] = useState<string>('');
  const [vendorId, setVendorId] = useState<string>(initialApplication?.vendor_id || '');
  const [saveToVendorList, setSaveToVendorList] = useState<boolean>(
    !initialApplication?.vendor_id
  );

  // Section 2: Kontrol Dokumen
  const [documentNo, setDocumentNo] = useState<string>(initialDocNo);
  const [applicationDate, setApplicationDate] = useState<string>(initialAppDate);
  const [effectiveDate, setEffectiveDate] = useState<string>(
    isEdit ? initialApplication?.effective_date || '' : ''
  );
  const [revision, setRevision] = useState<string>(
    String(isEdit ? initialApplication?.revision || 1 : 1)
  );

  // Section 3: Perusahaan, Penerima & Pemohon
  const [companyName, setCompanyName] = useState<string>(initialApplication?.company_name || '');
  const [companyCode, setCompanyCode] = useState<string>(initialApplication?.company_code || '');
  const [locationName, setLocationName] = useState<string>(initialApplication?.location_name || '');
  const [locationCode, setLocationCode] = useState<string>(initialApplication?.location_code || '');
  const [costCenterCode, setCostCenterCode] = useState<string>(
    initialApplication?.cost_center_code || ''
  );

  const [payeeName, setPayeeName] = useState<string>(initialApplication?.payee_name || '');
  const [payeeIdNo, setPayeeIdNo] = useState<string>(initialApplication?.payee_id_no || '');
  const [payeeExtNo, setPayeeExtNo] = useState<string>(initialApplication?.payee_ext_no || '');
  const [projectNo, setProjectNo] = useState<string>(initialApplication?.project_no || '');

  const [applicantName, setApplicantName] = useState<string>(
    initialApplication?.applicant_name || cleanApplicantDisplayName(currentAdminName)
  );
  const [applicantIdNo, setApplicantIdNo] = useState<string>(
    initialApplication?.applicant_id_no || ''
  );
  const [applicantExtNo, setApplicantExtNo] = useState<string>(
    initialApplication?.applicant_ext_no || ''
  );

  // Section 4: Usage, Rekening & Jumlah
  const [usageDescription, setUsageDescription] = useState<string>(
    initialApplication?.usage_description || ''
  );
  const [bankName, setBankName] = useState<string>(initialApplication?.bank_name || '');
  const [bankAccountNo, setBankAccountNo] = useState<string>(
    initialApplication?.bank_account_no || ''
  );
  const [bankAccountHolder, setBankAccountHolder] = useState<string>(
    initialApplication?.bank_account_holder || ''
  );

  const [isForPayment, setIsForPayment] = useState<boolean>(
    initialApplication?.is_for_payment ?? true
  );
  const [paymentAmount, setPaymentAmount] = useState<string>(
    initialApplication?.payment_amount && initialApplication.payment_amount > 0
      ? String(initialApplication.payment_amount)
      : ''
  );

  const [isWriteOffAdvance, setIsWriteOffAdvance] = useState<boolean>(
    initialApplication?.is_write_off_advance ?? false
  );
  const [advanceNo, setAdvanceNo] = useState<string>(initialApplication?.advance_no || '');
  const [writeOffAmount, setWriteOffAmount] = useState<string>(
    initialApplication?.write_off_amount && initialApplication.write_off_amount > 0
      ? String(initialApplication.write_off_amount)
      : ''
  );

  const [paymentType, setPaymentType] = useState<PaymentType>(
    initialApplication?.payment_type || 'unset'
  );
  const [chequeGiroNo, setChequeGiroNo] = useState<string>(
    initialApplication?.cheque_giro_no || ''
  );
  const [paymentTypeOther, setPaymentTypeOther] = useState<string>(
    initialApplication?.payment_type_other || ''
  );

  // Section 5: Lampiran Digital (Hybrid Storage)
  const [storageTarget, setStorageTarget] = useState<'supabase' | 'gdrive'>(
    storageInfo?.defaultProvider === 'gdrive' && storageInfo.gdriveReady ? 'gdrive' : 'supabase'
  );
  const [invoiceFiles, setInvoiceFiles] = useState<PaymentAttachmentFile[]>(
    isEdit && Array.isArray(initialApplication?.invoice_files)
      ? initialApplication.invoice_files
      : []
  );
  const [queuedInvoiceFiles, setQueuedInvoiceFiles] = useState<File[]>([]);

  const [evidenceFiles, setEvidenceFiles] = useState<PaymentAttachmentFile[]>(
    isEdit && Array.isArray(initialApplication?.evidence_files)
      ? initialApplication.evidence_files
      : []
  );
  const [queuedEvidenceFiles, setQueuedEvidenceFiles] = useState<File[]>([]);
  const [numberOfEvidences, setNumberOfEvidences] = useState<string>(
    String(
      isEdit
        ? initialApplication?.number_of_evidences ?? initialApplication?.evidence_files?.length ?? 0
        : 0
    )
  );

  // Section 6: Status & Pejabat Persetujuan
  const [status, setStatus] = useState<PaymentApplicationStatus>(
    isEdit ? initialApplication?.status || 'submitted' : 'submitted'
  );
  const [rejectionReason, setRejectionReason] = useState<string>(
    isEdit ? initialApplication?.rejection_reason || '' : ''
  );
  const [superiorName, setSuperiorName] = useState<string>(
    initialApplication?.superior_name || DEFAULT_SUPERIOR_NAME
  );
  const [requestApprovedBy, setRequestApprovedBy] = useState<string>(
    isEdit ? initialApplication?.request_approved_by || '' : ''
  );
  const [requestApprovedDate, setRequestApprovedDate] = useState<string>(
    isEdit ? initialApplication?.request_approved_date || '' : ''
  );
  const [accountingVerifiedBy, setAccountingVerifiedBy] = useState<string>(
    isEdit ? initialApplication?.accounting_verified_by || '' : ''
  );
  const [accountingVerifiedDate, setAccountingVerifiedDate] = useState<string>(
    isEdit ? initialApplication?.accounting_verified_date || '' : ''
  );
  const [paymentApprovedBy, setPaymentApprovedBy] = useState<string>(
    initialApplication?.payment_approved_by || DEFAULT_PAYMENT_APPROVER_NAME
  );
  const [paymentApprovedTitle, setPaymentApprovedTitle] = useState<string>(
    initialApplication?.payment_approved_title || DEFAULT_PAYMENT_APPROVER_TITLE
  );
  const [paymentApprovedDate, setPaymentApprovedDate] = useState<string>(
    isEdit ? initialApplication?.payment_approved_date || '' : ''
  );
  const [cashierName, setCashierName] = useState<string>(
    isEdit ? initialApplication?.cashier_name || '' : ''
  );
  const [cashierDate, setCashierDate] = useState<string>(
    isEdit ? initialApplication?.cashier_date || '' : ''
  );
  const [receivedByName, setReceivedByName] = useState<string>(
    isEdit ? initialApplication?.received_by_name || '' : ''
  );
  const [receivedDate, setReceivedDate] = useState<string>(
    isEdit ? initialApplication?.received_date || '' : ''
  );
  const [internalNotes, setInternalNotes] = useState<string>(
    isEdit ? initialApplication?.internal_notes || '' : ''
  );

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const filteredVendors = useMemo(() => {
    const q = vendorSearch.trim().toLowerCase();
    if (!q) return activeVendors;
    return activeVendors.filter((v) =>
      [v.company_name, v.payee_name, v.bank_name, v.bank_account_no, v.company_code]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q))
    );
  }, [activeVendors, vendorSearch]);

  const usagePreviewLines = useMemo(
    () => buildUsagePrintLines(usageDescription, bankName, bankAccountNo, bankAccountHolder),
    [usageDescription, bankName, bankAccountNo, bankAccountHolder]
  );

  const parsedPaymentAmount = Number(paymentAmount) || 0;
  const parsedWriteOffAmount = Number(writeOffAmount) || 0;

  const handleSelectVendor = (selectedId: string) => {
    setVendorId(selectedId);
    if (!selectedId) {
      setSaveToVendorList(true);
      return;
    }

    const vendor = vendors.find((v) => v.id === selectedId);
    if (!vendor) return;

    setCompanyName(vendor.company_name || '');
    setCompanyCode(vendor.company_code || '');
    setLocationName(vendor.location_name || '');
    setLocationCode(vendor.location_code || '');
    setPayeeName(vendor.payee_name || '');
    setPayeeIdNo(vendor.payee_id_no || '');
    setPayeeExtNo(vendor.payee_ext_no || '');
    setBankName(vendor.bank_name || '');
    setBankAccountNo(vendor.bank_account_no || '');
    setBankAccountHolder(vendor.bank_account_holder || '');
    setCostCenterCode(vendor.default_cost_center_code || '');
    setProjectNo(vendor.default_project_no || '');

    if ((!isEdit || !usageDescription.trim()) && vendor.default_usage) {
      setUsageDescription(vendor.default_usage);
    }
    if ((!isEdit || parsedPaymentAmount <= 0) && vendor.default_amount && vendor.default_amount > 0) {
      setPaymentAmount(String(vendor.default_amount));
    }
    if (
      (!isEdit || paymentType === 'unset') &&
      vendor.default_payment_type &&
      vendor.default_payment_type !== 'unset'
    ) {
      setPaymentType(vendor.default_payment_type);
    }

    setSaveToVendorList(false);
  };

  const handleAutoDocNo = () => {
    const nextNo = generatePaymentDocumentNo(applicationDate || todayWIB, existingDocNos);
    setDocumentNo(nextNo);
  };

  const syncEvidenceCount = (nextExistingCount: number, nextQueuedCount: number) => {
    setNumberOfEvidences(String(nextExistingCount + nextQueuedCount));
  };

  const handleAddGDriveLink = (
    category: 'invoice' | 'evidence',
    rawName: string,
    rawUrl: string
  ): string | null => {
    const url = rawUrl.trim();
    if (!url || !/^https?:\/\//i.test(url)) {
      return 'URL harus valid dan diawali dengan http:// atau https://';
    }
    const name = rawName.trim() || (category === 'invoice' ? 'Link Invoice GDrive' : 'Link Bukti GDrive');

    const newItem: PaymentAttachmentFile = {
      id: createLocalId('link'),
      category,
      name,
      url,
      provider: 'gdrive_link',
      uploaded_at: new Date().toISOString(),
    };

    if (category === 'invoice') {
      setInvoiceFiles((prev) => [...prev, newItem]);
    } else {
      const next = [...evidenceFiles, newItem];
      setEvidenceFiles(next);
      syncEvidenceCount(next.length, queuedEvidenceFiles.length);
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const trimmedDocNo = documentNo.trim();
    const trimmedCompany = companyName.trim();
    const trimmedPayee = payeeName.trim();
    const trimmedApplicant = applicantName.trim();

    if (!trimmedDocNo) {
      setModalError('Nomor Dokumen (Document No.) wajib diisi.');
      return;
    }
    if (!applicationDate) {
      setModalError('Tanggal Pengajuan (Date) wajib diisi.');
      return;
    }
    if (!trimmedCompany) {
      setModalError('Nama Perusahaan (Company Name) wajib diisi.');
      return;
    }
    if (!trimmedPayee) {
      setModalError('Nama Penerima (Payee Name) wajib diisi.');
      return;
    }
    if (!trimmedApplicant) {
      setModalError('Nama Pemohon (Applicant Name) wajib diisi.');
      return;
    }
    if (isForPayment && parsedPaymentAmount < 0) {
      setModalError('Nominal pembayaran tidak boleh negatif.');
      return;
    }
    if (isWriteOffAdvance && parsedWriteOffAmount < 0) {
      setModalError('Nominal Write-off Advances tidak boleh negatif.');
      return;
    }

    const parsedRevision = Math.max(1, Number.parseInt(revision, 10) || 1);
    const parsedEvidenceCount = Math.max(0, Number.parseInt(numberOfEvidences, 10) || 0);

    const payload: Record<string, unknown> = {
      ...(isEdit && initialApplication?.id ? { id: initialApplication.id } : {}),
      vendor_id: vendorId || null,
      document_no: trimmedDocNo,
      effective_date: effectiveDate || null,
      revision: parsedRevision,
      company_name: trimmedCompany,
      company_code: companyCode.trim().toUpperCase(),
      location_name: locationName.trim(),
      location_code: locationCode.trim().toUpperCase(),
      application_date: applicationDate,
      cost_center_code: costCenterCode.trim().toUpperCase(),
      payee_name: trimmedPayee,
      payee_id_no: payeeIdNo.trim(),
      payee_ext_no: payeeExtNo.trim(),
      project_no: projectNo.trim().toUpperCase(),
      applicant_name: trimmedApplicant,
      applicant_id_no: applicantIdNo.trim(),
      applicant_ext_no: applicantExtNo.trim(),
      number_of_evidences: parsedEvidenceCount,
      invoice_files: invoiceFiles,
      evidence_files: evidenceFiles,
      usage_description: usageDescription,
      bank_name: bankName.trim(),
      bank_account_no: bankAccountNo.trim(),
      bank_account_holder: bankAccountHolder.trim(),
      is_for_payment: isForPayment,
      payment_amount: isForPayment ? Math.round(parsedPaymentAmount) : 0,
      is_write_off_advance: isWriteOffAdvance,
      advance_no: isWriteOffAdvance ? advanceNo.trim() : '',
      write_off_amount: isWriteOffAdvance ? Math.round(parsedWriteOffAmount) : 0,
      payment_type: paymentType,
      cheque_giro_no: paymentType === 'cheque_giro' ? chequeGiroNo.trim() : '',
      payment_type_other: paymentType === 'others' ? paymentTypeOther.trim() : '',
      status,
      superior_name: superiorName.trim() || DEFAULT_SUPERIOR_NAME,
      request_approved_by: requestApprovedBy.trim(),
      request_approved_date: requestApprovedDate || null,
      accounting_verified_by: accountingVerifiedBy.trim(),
      accounting_verified_date: accountingVerifiedDate || null,
      payment_approved_by: paymentApprovedBy.trim() || DEFAULT_PAYMENT_APPROVER_NAME,
      payment_approved_title: paymentApprovedTitle.trim() || DEFAULT_PAYMENT_APPROVER_TITLE,
      payment_approved_date: paymentApprovedDate || null,
      cashier_name: cashierName.trim(),
      cashier_date: cashierDate || null,
      received_by_name: receivedByName.trim(),
      received_date: receivedDate || null,
      rejection_reason: status === 'rejected' ? rejectionReason.trim() : '',
      internal_notes: internalNotes.trim(),
      saveToVendorList,
      storageTarget,
    };

    const formData = new FormData();
    formData.append('payload', JSON.stringify(payload));
    queuedInvoiceFiles.forEach((file) => {
      formData.append('invoiceFiles', file);
    });
    queuedEvidenceFiles.forEach((file) => {
      formData.append('evidenceFiles', file);
    });

    setIsSubmitting(true);
    try {
      await onSubmitForm(formData, isEdit);
      onClose();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Gagal menyimpan Payment Application.';
      setModalError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const titleText =
    mode === 'edit'
      ? `Edit Payment Application`
      : mode === 'duplicate'
      ? 'Duplikat Payment Application'
      : 'Buat Payment Application Baru';

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="bg-slate-900 border border-amber-500/25 rounded-2xl max-w-4xl w-full max-h-[94vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Sticky Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-800 bg-slate-900/95 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-amber-400" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm text-white truncate">{titleText}</h3>
                {mode === 'duplicate' && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                    Salinan Baru
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                Yayasan Guang Ji — Formulir Permohonan Pembayaran A4 ({documentNo || 'Auto'})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
            {modalError && (
              <div className="p-3 bg-rose-950/60 border border-rose-800 rounded-xl text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            {/* 1. Master Vendor Quick-Picker Bar */}
            <section className="rounded-2xl bg-slate-950/80 border border-amber-500/20 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className={`${sectionHeaderClass} text-amber-400`}>
                  <Building2 className="w-3.5 h-3.5" />
                  <span>1. Quick-Picker Master Vendor</span>
                </div>
                {onOpenAddVendor && (
                  <button
                    type="button"
                    onClick={onOpenAddVendor}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[11px] font-semibold cursor-pointer transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Vendor Baru</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  placeholder="Cari nama vendor / bank / rekening..."
                  value={vendorSearch}
                  onChange={(e) => setVendorSearch(e.target.value)}
                  className={inputClass}
                />
                <div className="md:col-span-2">
                  <select
                    value={vendorId}
                    onChange={(e) => handleSelectVendor(e.target.value)}
                    className={inputClass}
                  >
                    <option value="">— Pilih Master Vendor (atau isi manual di bawah) —</option>
                    {filteredVendors.map((v) => {
                      const bankText = [v.bank_name, v.bank_account_no].filter(Boolean).join(' ');
                      return (
                        <option key={v.id} value={v.id}>
                          {v.company_name} — {v.payee_name}
                          {bankText ? ` (${bankText})` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer select-none pt-0.5">
                <input
                  type="checkbox"
                  checked={saveToVendorList}
                  onChange={(e) => setSaveToVendorList(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-slate-700 bg-slate-900 accent-amber-500 cursor-pointer"
                />
                <span className="text-[11px] text-slate-300">
                  Simpan / perbarui data ini ke Master Vendor
                </span>
              </label>
            </section>

            {/* 2. Kontrol Dokumen */}
            <section className="space-y-3">
              <div className={`${sectionHeaderClass} text-amber-400`}>
                <FileText className="w-3.5 h-3.5" />
                <span>2. Kontrol Dokumen</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <label className={labelClass}>
                    Document No. <span className="text-rose-400">*</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      placeholder="PA/SXY/26/XII/001"
                      value={documentNo}
                      onChange={(e) => setDocumentNo(e.target.value)}
                      className={`${inputClass} font-mono font-semibold text-amber-300`}
                    />
                    <button
                      type="button"
                      onClick={handleAutoDocNo}
                      title="Generate nomor dokumen otomatis"
                      className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Auto Nomor</span>
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-3">
                  <label className={labelClass}>
                    Tanggal Pengajuan (Date) <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={applicationDate}
                    onChange={(e) => setApplicationDate(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className={labelClass}>Effective Date</label>
                  <input
                    type="date"
                    value={effectiveDate}
                    onChange={(e) => setEffectiveDate(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className={labelClass}>Revision</label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={revision}
                    onChange={(e) => setRevision(e.target.value)}
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
              </div>
            </section>

            {/* 3. Perusahaan, Penerima & Pemohon */}
            <section className="space-y-3 pt-4 border-t border-slate-800/80">
              <div className={`${sectionHeaderClass} text-amber-400`}>
                <Building2 className="w-3.5 h-3.5" />
                <span>3. Perusahaan, Penerima & Pemohon</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <label className={labelClass}>
                    Company Name <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Nama perusahaan / vendor"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass}>
                    Co. Code <span className="text-[10px] text-slate-500">(4)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    placeholder="SXY"
                    value={companyCode}
                    onChange={(e) => setCompanyCode(e.target.value.toUpperCase())}
                    className={`${inputClass} font-mono uppercase`}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className={labelClass}>Location Name</label>
                  <input
                    type="text"
                    placeholder="Yogyakarta"
                    value={locationName}
                    onChange={(e) => setLocationName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass}>Loc. Code</label>
                  <input
                    type="text"
                    maxLength={8}
                    placeholder="YGY"
                    value={locationCode}
                    onChange={(e) => setLocationCode(e.target.value.toUpperCase())}
                    className={`${inputClass} font-mono uppercase`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-4">
                  <label className={labelClass}>
                    Payee Name (Penerima) <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Nama penerima dana"
                    value={payeeName}
                    onChange={(e) => setPayeeName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className={labelClass}>Payee ID / NIK</label>
                  <input
                    type="text"
                    placeholder="NIK / ID"
                    value={payeeIdNo}
                    onChange={(e) => setPayeeIdNo(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass}>Payee Ext No.</label>
                  <input
                    type="text"
                    placeholder="Ext / HP"
                    value={payeeExtNo}
                    onChange={(e) => setPayeeExtNo(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className={labelClass}>
                    Cost Center <span className="text-[10px] text-slate-500">(maks 7)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={7}
                    placeholder="CC01234"
                    value={costCenterCode}
                    onChange={(e) => setCostCenterCode(e.target.value.toUpperCase())}
                    className={`${inputClass} font-mono uppercase`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-4">
                  <label className={labelClass}>
                    Applicant Name (Pemohon) <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Nama pemohon"
                    value={applicantName}
                    onChange={(e) => setApplicantName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className={labelClass}>Applicant ID / NIK</label>
                  <input
                    type="text"
                    placeholder="NIK / ID"
                    value={applicantIdNo}
                    onChange={(e) => setApplicantIdNo(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass}>Applicant Ext No.</label>
                  <input
                    type="text"
                    placeholder="Ext / HP"
                    value={applicantExtNo}
                    onChange={(e) => setApplicantExtNo(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className={labelClass}>
                    Project No. / Act ID <span className="text-[10px] text-slate-500">(maks 7)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={7}
                    placeholder="SXY2026"
                    value={projectNo}
                    onChange={(e) => setProjectNo(e.target.value.toUpperCase())}
                    className={`${inputClass} font-mono uppercase`}
                  />
                </div>
              </div>
            </section>

            {/* 4. Keperluan (Usage), Rekening Bank & Jumlah Pembayaran */}
            <section className="space-y-3.5 pt-4 border-t border-slate-800/80">
              <div className={`${sectionHeaderClass} text-emerald-400`}>
                <Landmark className="w-3.5 h-3.5" />
                <span>4. Keperluan (Usage), Rekening Bank & Jumlah Pembayaran</span>
              </div>

              <div>
                <label className={labelClass}>Usage / Keperluan (Multi-baris)</label>
                <textarea
                  rows={3}
                  placeholder={
                    'Contoh:\nPembayaran Pengawasan Proyek\nGedung Sekolah Guang Ming Pusat\nPeriode Desember 2026'
                  }
                  value={usageDescription}
                  onChange={(e) => setUsageDescription(e.target.value)}
                  className={`${inputClass} resize-y`}
                />
              </div>

              {/* Structured Bank Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={labelClass}>Nama Bank</label>
                  <input
                    type="text"
                    placeholder="Mandiri / BCA / BNI"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>No. Rekening</label>
                  <input
                    type="text"
                    placeholder="137-000-5124-272"
                    value={bankAccountNo}
                    onChange={(e) => setBankAccountNo(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelClass}>Atas Nama Rekening</label>
                  <input
                    type="text"
                    placeholder="Sesuai buku tabungan"
                    value={bankAccountHolder}
                    onChange={(e) => setBankAccountHolder(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              {/* Live Preview 6 Baris Cetakan A4 */}
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Live Preview 6 Baris Cetakan A4 (Kolom Usage)
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Info rekening otomatis ditempatkan di baris bawah
                  </span>
                </div>
                <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-lg overflow-hidden bg-slate-900/40">
                  {usagePreviewLines.map((line, idx) => (
                    <div
                      key={`preview-line-${idx}`}
                      className="flex items-center gap-2 px-2.5 py-1 text-[11px] font-mono min-h-[22px]"
                    >
                      <span className="text-slate-600 w-4 shrink-0 select-none">{idx + 1}.</span>
                      <span className={line ? 'text-amber-100 truncate' : 'text-slate-700 italic'}>
                        {line || '(kosong)'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* For Payment & Write-off Advances */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div
                  className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                    isForPayment
                      ? 'bg-amber-500/5 border-amber-500/30'
                      : 'bg-slate-950/60 border-slate-800'
                  }`}
                >
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isForPayment}
                      onChange={(e) => setIsForPayment(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-700 bg-slate-900 accent-amber-500 cursor-pointer"
                    />
                    <span className="text-xs font-bold text-white">
                      For Payment (Permohonan Pembayaran)
                    </span>
                  </label>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] text-slate-400">Jumlah Pembayaran (Rp)</label>
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono text-[11px] font-bold tabular-nums">
                        {formatRupiahVoucher(isForPayment ? parsedPaymentAmount : 0)}
                      </span>
                    </div>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      disabled={!isForPayment}
                      placeholder="23000000"
                      value={paymentAmount}
                      onChange={(e) => setPaymentAmount(e.target.value)}
                      className={`${inputClass} font-mono tabular-nums disabled:opacity-40`}
                    />
                  </div>
                </div>

                <div
                  className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                    isWriteOffAdvance
                      ? 'bg-sky-500/5 border-sky-500/30'
                      : 'bg-slate-950/60 border-slate-800'
                  }`}
                >
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isWriteOffAdvance}
                      onChange={(e) => setIsWriteOffAdvance(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-700 bg-slate-900 accent-sky-500 cursor-pointer"
                    />
                    <span className="text-xs font-bold text-white">
                      For Write-off Advances (Penghapusbukuan Pinjaman)
                    </span>
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Advance No.</label>
                      <input
                        type="text"
                        disabled={!isWriteOffAdvance}
                        placeholder="ADV/..."
                        value={advanceNo}
                        onChange={(e) => setAdvanceNo(e.target.value)}
                        className={`${inputClass} font-mono disabled:opacity-40`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Write-off Amount
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        disabled={!isWriteOffAdvance}
                        placeholder="0"
                        value={writeOffAmount}
                        onChange={(e) => setWriteOffAmount(e.target.value)}
                        className={`${inputClass} font-mono tabular-nums disabled:opacity-40`}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Type of Payment */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Type of Payment / Jenis Pembayaran</label>
                  <select
                    value={paymentType}
                    onChange={(e) => setPaymentType(e.target.value as PaymentType)}
                    className={inputClass}
                  >
                    {PAYMENT_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {paymentType === 'cheque_giro' && (
                  <div>
                    <label className={labelClass}>No. Cek / Bilyet Giro</label>
                    <input
                      type="text"
                      placeholder="Contoh: BG 123456"
                      value={chequeGiroNo}
                      onChange={(e) => setChequeGiroNo(e.target.value)}
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                )}

                {paymentType === 'others' && (
                  <div>
                    <label className={labelClass}>Keterangan Jenis Pembayaran Lainnya</label>
                    <input
                      type="text"
                      placeholder="Contoh: Virtual Account / QRIS"
                      value={paymentTypeOther}
                      onChange={(e) => setPaymentTypeOther(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                )}
              </div>
            </section>

            {/* 5. Upload Invoice Digital & Bukti Slip (Hybrid Storage) */}
            <section className="space-y-3.5 pt-4 border-t border-slate-800/80">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className={`${sectionHeaderClass} text-amber-400`}>
                  <Cloud className="w-3.5 h-3.5" />
                  <span>5. Upload Invoice Digital & Bukti Slip (Hybrid Storage)</span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
                    <Cloud className="w-3 h-3" />
                    <span>
                      {storageTarget === 'gdrive' && storageInfo?.gdriveReady
                        ? 'Google Drive'
                        : 'Supabase Storage (Default)'}
                    </span>
                  </span>

                  {storageInfo?.gdriveReady && (
                    <select
                      aria-label="Target penyimpanan upload"
                      value={storageTarget}
                      onChange={(e) =>
                        setStorageTarget(e.target.value === 'gdrive' ? 'gdrive' : 'supabase')
                      }
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/40 cursor-pointer"
                    >
                      <option value="supabase">Supabase Storage (Default)</option>
                      <option value="gdrive">Google Drive</option>
                    </select>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                <AttachmentBox
                  category="invoice"
                  title="Box 1 — Upload Invoice Digital"
                  subtitle="Tagihan vendor, proforma, atau faktur pajak (PDF/JPG/PNG/WebP)"
                  existingFiles={invoiceFiles}
                  queuedFiles={queuedInvoiceFiles}
                  accent="amber"
                  onAddQueuedFiles={(files) => setQueuedInvoiceFiles((prev) => [...prev, ...files])}
                  onRemoveQueuedFile={(index) =>
                    setQueuedInvoiceFiles((prev) => prev.filter((_, i) => i !== index))
                  }
                  onRemoveExistingFile={(id) =>
                    setInvoiceFiles((prev) => prev.filter((f) => f.id !== id))
                  }
                  onAddGDriveLink={(name, url) => handleAddGDriveLink('invoice', name, url)}
                />

                <AttachmentBox
                  category="evidence"
                  title="Box 2 — Upload Bukti Slip / Kwitansi / BAST"
                  subtitle="Bukti transfer, kwitansi, surat jalan, atau berita acara serah terima"
                  existingFiles={evidenceFiles}
                  queuedFiles={queuedEvidenceFiles}
                  accent="emerald"
                  onAddQueuedFiles={(files) => {
                    const next = [...queuedEvidenceFiles, ...files];
                    setQueuedEvidenceFiles(next);
                    syncEvidenceCount(evidenceFiles.length, next.length);
                  }}
                  onRemoveQueuedFile={(index) => {
                    const next = queuedEvidenceFiles.filter((_, i) => i !== index);
                    setQueuedEvidenceFiles(next);
                    syncEvidenceCount(evidenceFiles.length, next.length);
                  }}
                  onRemoveExistingFile={(id) => {
                    const next = evidenceFiles.filter((f) => f.id !== id);
                    setEvidenceFiles(next);
                    syncEvidenceCount(next.length, queuedEvidenceFiles.length);
                  }}
                  onAddGDriveLink={(name, url) => handleAddGDriveLink('evidence', name, url)}
                  extraHeaderControl={
                    <div className="flex items-center gap-1.5">
                      <label
                        htmlFor="pa-num-evidences"
                        className="text-[10px] font-medium text-slate-400 whitespace-nowrap"
                      >
                        Jml. Bukti Slip:
                      </label>
                      <input
                        id="pa-num-evidences"
                        type="number"
                        min={0}
                        step={1}
                        value={numberOfEvidences}
                        onChange={(e) => setNumberOfEvidences(e.target.value)}
                        className="w-16 text-xs font-mono text-center px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      />
                    </div>
                  }
                />
              </div>
            </section>

            {/* 6. Status & Pejabat Persetujuan */}
            <section className="space-y-3.5 pt-4 border-t border-slate-800/80">
              <div className={`${sectionHeaderClass} text-amber-400`}>
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>6. Status & Pejabat Persetujuan (Semua Dapat Diubah)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Status Dokumen</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as PaymentApplicationStatus)}
                    className={inputClass}
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {status === 'rejected' && (
                  <div>
                    <label className={labelClass}>Alasan Penolakan</label>
                    <input
                      type="text"
                      placeholder="Contoh: Lampiran faktur pajak belum lengkap"
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      className={`${inputClass} border-rose-500/40`}
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={labelClass}>Superior (Request Approval)</label>
                  <input
                    type="text"
                    placeholder={DEFAULT_SUPERIOR_NAME}
                    value={superiorName}
                    onChange={(e) => setSuperiorName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Request Approved By</label>
                  <input
                    type="text"
                    placeholder="Opsional"
                    value={requestApprovedBy}
                    onChange={(e) => setRequestApprovedBy(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Request Approved Date</label>
                  <input
                    type="date"
                    value={requestApprovedDate}
                    onChange={(e) => setRequestApprovedDate(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Accounting Verification By</label>
                  <input
                    type="text"
                    placeholder="Opsional"
                    value={accountingVerifiedBy}
                    onChange={(e) => setAccountingVerifiedBy(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Accounting Verification Date</label>
                  <input
                    type="date"
                    value={accountingVerifiedDate}
                    onChange={(e) => setAccountingVerifiedDate(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={labelClass}>Approved By (Payment Approval)</label>
                  <input
                    type="text"
                    placeholder={DEFAULT_PAYMENT_APPROVER_NAME}
                    value={paymentApprovedBy}
                    onChange={(e) => setPaymentApprovedBy(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Jabatan Penyetuju</label>
                  <input
                    type="text"
                    placeholder={DEFAULT_PAYMENT_APPROVER_TITLE}
                    value={paymentApprovedTitle}
                    onChange={(e) => setPaymentApprovedTitle(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Payment Approved Date</label>
                  <input
                    type="date"
                    value={paymentApprovedDate}
                    onChange={(e) => setPaymentApprovedDate(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className={labelClass}>Cashier Name</label>
                  <input
                    type="text"
                    placeholder="Opsional"
                    value={cashierName}
                    onChange={(e) => setCashierName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Cashier Date</label>
                  <input
                    type="date"
                    value={cashierDate}
                    onChange={(e) => setCashierDate(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelClass}>Received By Name</label>
                  <input
                    type="text"
                    placeholder="Opsional"
                    value={receivedByName}
                    onChange={(e) => setReceivedByName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Received Date</label>
                  <input
                    type="date"
                    value={receivedDate}
                    onChange={(e) => setReceivedDate(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>Catatan Internal Admin</label>
                <textarea
                  rows={2}
                  placeholder="Catatan internal yang tidak tercetak pada formulir A4..."
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  className={`${inputClass} resize-y`}
                />
              </div>
            </section>
          </div>

          {/* Sticky Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-3.5 border-t border-slate-800 bg-slate-900/95 shrink-0">
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span>Nominal:</span>
              <span className="font-mono font-bold text-amber-400 tabular-nums">
                {formatRupiahVoucher(
                  isForPayment ? parsedPaymentAmount : isWriteOffAdvance ? parsedWriteOffAmount : 0
                )}
              </span>
              {(queuedInvoiceFiles.length > 0 || queuedEvidenceFiles.length > 0) && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-semibold">
                  {queuedInvoiceFiles.length + queuedEvidenceFiles.length} file siap diupload
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md shadow-amber-500/20 cursor-pointer disabled:opacity-50 transition-all"
              >
                {isSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                )}
                <span>
                  {isSubmitting
                    ? 'Menyimpan...'
                    : isEdit
                    ? 'Simpan Perubahan'
                    : isDuplicate
                    ? 'Simpan Salinan PA'
                    : 'Simpan Payment Application'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

interface DeleteApplicationModalProps {
  application: PaymentApplication;
  onClose: () => void;
  onConfirmDelete: (app: PaymentApplication) => Promise<void>;
}

function DeleteApplicationModal({
  application,
  onClose,
  onConfirmDelete,
}: DeleteApplicationModalProps) {
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleDelete = async () => {
    setIsDeleting(true);
    setError(null);
    try {
      await onConfirmDelete(application);
      onClose();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Gagal menghapus Payment Application.';
      setError(message);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-rose-500/30 rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4">
        <div className="w-12 h-12 rounded-full bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto border border-rose-500/20">
          <Trash2 className="w-6 h-6" />
        </div>
        <div className="text-center">
          <h3 className="font-bold text-sm text-white">Hapus Payment Application?</h3>
          <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
            Anda yakin ingin menghapus pengajuan{' '}
            <strong className="text-white font-mono">{application.document_no}</strong> untuk{' '}
            <strong className="text-white">{application.company_name}</strong> senilai{' '}
            <strong className="text-amber-400 font-mono">
              {formatRupiahVoucher(
                application.is_for_payment
                  ? application.payment_amount
                  : application.write_off_amount
              )}
            </strong>
            ? Aksi ini permanen.
          </p>
        </div>

        {error && (
          <div className="p-2.5 bg-rose-950/60 border border-rose-800 rounded-xl text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={isDeleting}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md shadow-rose-950/40 cursor-pointer disabled:opacity-50"
          >
            {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Ya, Hapus PA</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function PaymentApplicationModal({
  mode,
  initialApplication,
  deletingApplication,
  vendors,
  existingDocNos,
  currentAdminName,
  storageInfo,
  onClose,
  onCloseDelete,
  onSubmitForm,
  onConfirmDelete,
  onOpenAddVendor,
}: PaymentApplicationModalProps) {
  const formKey = `${mode ?? 'closed'}-${initialApplication?.id ?? initialApplication?.vendor_id ?? 'new'}`;

  return (
    <>
      {mode && (
        <PaymentApplicationFormInner
          key={formKey}
          mode={mode}
          initialApplication={initialApplication}
          vendors={vendors}
          existingDocNos={existingDocNos}
          currentAdminName={currentAdminName}
          storageInfo={storageInfo}
          onClose={onClose}
          onSubmitForm={onSubmitForm}
          onOpenAddVendor={onOpenAddVendor}
        />
      )}

      {deletingApplication && (
        <DeleteApplicationModal
          key={`pa-delete-${deletingApplication.id}`}
          application={deletingApplication}
          onClose={onCloseDelete}
          onConfirmDelete={onConfirmDelete}
        />
      )}
    </>
  );
}
