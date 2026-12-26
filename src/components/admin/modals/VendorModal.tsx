'use client';

import React, { useState } from 'react';
import {
  Building2,
  X,
  AlertCircle,
  Loader2,
  Trash2,
  Check,
  Landmark,
  FileText,
} from 'lucide-react';
import type { PaymentType, PaymentVendor } from '@/types/payment';
import { formatRupiahVoucher } from '@/lib/payment-utils';

interface VendorModalProps {
  showAddModal: boolean;
  editingVendor: PaymentVendor | null;
  deletingVendor: PaymentVendor | null;
  onCloseAdd: () => void;
  onCloseEdit: () => void;
  onCloseDelete: () => void;
  onSubmitSave: (
    data: Partial<PaymentVendor> & { company_name: string; payee_name: string },
    editingId?: string
  ) => Promise<void>;
  onConfirmDelete: (vendor: PaymentVendor) => Promise<void>;
}

const PAYMENT_TYPE_OPTIONS: { value: PaymentType; label: string }[] = [
  { value: 'unset', label: 'Belum dipilih (kosong di form)' },
  { value: 'cash', label: 'Tunai / Cash' },
  { value: 'cheque_giro', label: 'Cek / Bilyet Giro' },
  { value: 'letter_transfer', label: 'Letter Transfer' },
  { value: 'telegraphic_transfer', label: 'Telegraphic Transfer (TT)' },
  { value: 'others', label: 'Lain-lain' },
];

const inputClass =
  'w-full text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500/40 transition-colors';
const labelClass = 'block text-xs font-medium text-slate-300 mb-1';

interface VendorFormInnerProps {
  vendor: PaymentVendor | null;
  onClose: () => void;
  onSubmitSave: (
    data: Partial<PaymentVendor> & { company_name: string; payee_name: string },
    editingId?: string
  ) => Promise<void>;
}

function VendorFormInner({ vendor, onClose, onSubmitSave }: VendorFormInnerProps) {
  const isEdit = Boolean(vendor);

  const [companyName, setCompanyName] = useState<string>(vendor?.company_name || '');
  const [companyCode, setCompanyCode] = useState<string>(vendor?.company_code || '');
  const [locationName, setLocationName] = useState<string>(vendor?.location_name || '');
  const [locationCode, setLocationCode] = useState<string>(vendor?.location_code || '');

  const [payeeName, setPayeeName] = useState<string>(vendor?.payee_name || '');
  const [payeeIdNo, setPayeeIdNo] = useState<string>(vendor?.payee_id_no || '');
  const [payeeExtNo, setPayeeExtNo] = useState<string>(vendor?.payee_ext_no || '');

  const [bankName, setBankName] = useState<string>(vendor?.bank_name || '');
  const [bankAccountNo, setBankAccountNo] = useState<string>(vendor?.bank_account_no || '');
  const [bankAccountHolder, setBankAccountHolder] = useState<string>(vendor?.bank_account_holder || '');

  const [defaultCostCenterCode, setDefaultCostCenterCode] = useState<string>(
    vendor?.default_cost_center_code || ''
  );
  const [defaultProjectNo, setDefaultProjectNo] = useState<string>(vendor?.default_project_no || '');
  const [defaultUsage, setDefaultUsage] = useState<string>(vendor?.default_usage || '');
  const [defaultAmount, setDefaultAmount] = useState<string>(
    vendor?.default_amount && vendor.default_amount > 0 ? String(vendor.default_amount) : ''
  );
  const [defaultPaymentType, setDefaultPaymentType] = useState<PaymentType>(
    vendor?.default_payment_type || 'unset'
  );

  const [notes, setNotes] = useState<string>(vendor?.notes || '');
  const [isActive, setIsActive] = useState<boolean>(vendor?.is_active ?? true);

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const parsedAmount = Number(defaultAmount);
  const hasValidAmount = defaultAmount.trim() !== '' && Number.isFinite(parsedAmount) && parsedAmount >= 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const trimmedCompany = companyName.trim();
    const trimmedPayee = payeeName.trim();

    if (!trimmedCompany) {
      setModalError('Nama Perusahaan (Company Name) wajib diisi.');
      return;
    }
    if (!trimmedPayee) {
      setModalError('Nama Penerima (Payee Name) wajib diisi.');
      return;
    }
    if (defaultAmount.trim() !== '' && (!Number.isFinite(parsedAmount) || parsedAmount < 0)) {
      setModalError('Default Nominal harus berupa angka positif yang valid.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmitSave(
        {
          company_name: trimmedCompany,
          company_code: companyCode.trim().toUpperCase() || undefined,
          location_name: locationName.trim() || undefined,
          location_code: locationCode.trim().toUpperCase() || undefined,
          payee_name: trimmedPayee,
          payee_id_no: payeeIdNo.trim() || undefined,
          payee_ext_no: payeeExtNo.trim() || undefined,
          bank_name: bankName.trim() || undefined,
          bank_account_no: bankAccountNo.trim() || undefined,
          bank_account_holder: bankAccountHolder.trim() || undefined,
          default_cost_center_code: defaultCostCenterCode.trim().toUpperCase() || undefined,
          default_project_no: defaultProjectNo.trim().toUpperCase() || undefined,
          default_usage: defaultUsage.trim() || undefined,
          default_amount: hasValidAmount && parsedAmount > 0 ? Math.round(parsedAmount) : undefined,
          default_payment_type: defaultPaymentType,
          notes: notes.trim() || undefined,
          is_active: isActive,
        },
        vendor?.id
      );
      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal menyimpan data master vendor.';
      setModalError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-amber-500/20 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Sticky Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/95 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center">
              <Building2 className="w-4 h-4 text-amber-400" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-white">
                {isEdit ? `Edit Master Vendor` : 'Tambah Master Vendor Baru'}
              </h3>
              <p className="text-[11px] text-slate-400">
                {isEdit
                  ? `Perbarui data vendor ${vendor?.company_name}`
                  : 'Simpan data perusahaan, penerima, & rekening untuk pengisian cepat Payment Application.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {modalError && (
              <div className="p-3 bg-rose-950/60 border border-rose-800 rounded-xl text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            {/* Section 1: Perusahaan & Lokasi */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-amber-400 text-[11px] font-bold uppercase tracking-wider">
                <Building2 className="w-3.5 h-3.5" />
                <span>Identitas Perusahaan & Penerima</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className={labelClass}>
                    Nama Perusahaan (Company Name) <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: PT. Mitra Beton Nusantara"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>
                    Company Code <span className="text-[10px] text-slate-500">(maks 4)</span>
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
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className={labelClass}>Location Name</label>
                  <input
                    type="text"
                    placeholder="Contoh: Jakarta / Yogyakarta"
                    value={locationName}
                    onChange={(e) => setLocationName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Location Code</label>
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className={labelClass}>
                    Nama Penerima (Payee) <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Nama lengkap penerima"
                    value={payeeName}
                    onChange={(e) => setPayeeName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>NIK / ID Penerima</label>
                  <input
                    type="text"
                    placeholder="3404xxxxxxxxxxxx"
                    value={payeeIdNo}
                    onChange={(e) => setPayeeIdNo(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelClass}>Ext. No. / Telp</label>
                  <input
                    type="text"
                    placeholder="Ext / No. HP"
                    value={payeeExtNo}
                    onChange={(e) => setPayeeExtNo(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Rekening Bank */}
            <div className="space-y-3 pt-4 border-t border-slate-800/80">
              <div className="flex items-center gap-2 text-emerald-400 text-[11px] font-bold uppercase tracking-wider">
                <Landmark className="w-3.5 h-3.5" />
                <span>Informasi Rekening Bank</span>
              </div>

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
            </div>

            {/* Section 3: Nilai Default Payment Application */}
            <div className="space-y-3 pt-4 border-t border-slate-800/80">
              <div className="flex items-center gap-2 text-amber-400 text-[11px] font-bold uppercase tracking-wider">
                <FileText className="w-3.5 h-3.5" />
                <span>Nilai Default Pengajuan (Opsional)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>
                    Default Cost Center Code <span className="text-[10px] text-slate-500">(maks 7)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={7}
                    placeholder="Contoh: CC01234"
                    value={defaultCostCenterCode}
                    onChange={(e) => setDefaultCostCenterCode(e.target.value.toUpperCase())}
                    className={`${inputClass} font-mono uppercase`}
                  />
                </div>
                <div>
                  <label className={labelClass}>
                    Default Project No. <span className="text-[10px] text-slate-500">(maks 7)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={7}
                    placeholder="Contoh: SXY2026"
                    value={defaultProjectNo}
                    onChange={(e) => setDefaultProjectNo(e.target.value.toUpperCase())}
                    className={`${inputClass} font-mono uppercase`}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>Default Keperluan (Usage)</label>
                <textarea
                  rows={2}
                  placeholder="Contoh: Pembayaran jasa / pengadaan material proyek..."
                  value={defaultUsage}
                  onChange={(e) => setDefaultUsage(e.target.value)}
                  className={`${inputClass} resize-y`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-slate-300">Default Nominal (Rp)</label>
                    {hasValidAmount && parsedAmount > 0 && (
                      <span className="text-[10px] font-mono font-semibold text-amber-400">
                        {formatRupiahVoucher(parsedAmount)}
                      </span>
                    )}
                  </div>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    placeholder="0"
                    value={defaultAmount}
                    onChange={(e) => setDefaultAmount(e.target.value)}
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className={labelClass}>Default Jenis Pembayaran</label>
                  <select
                    value={defaultPaymentType}
                    onChange={(e) => setDefaultPaymentType(e.target.value as PaymentType)}
                    className={inputClass}
                  >
                    {PAYMENT_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className={labelClass}>Catatan Vendor (Internal)</label>
                <textarea
                  rows={2}
                  placeholder="Info termin, kontak PIC, atau catatan tambahan..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className={`${inputClass} resize-y`}
                />
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-950/70 border border-slate-800 cursor-pointer hover:border-amber-500/30 transition-colors">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-700 bg-slate-900 accent-amber-500 cursor-pointer"
                />
                <div className="flex-1">
                  <span className="text-xs font-semibold text-white">Vendor Aktif</span>
                  <p className="text-[11px] text-slate-400">
                    Tampilkan vendor ini di Quick-Picker saat membuat Payment Application baru.
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isActive
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {isActive ? 'AKTIF' : 'NONAKTIF'}
                </span>
              </label>
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-800 bg-slate-900/95 shrink-0">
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
              <span>{isEdit ? 'Simpan Perubahan' : 'Simpan Master Vendor'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface VendorDeleteModalProps {
  vendor: PaymentVendor;
  onClose: () => void;
  onConfirmDelete: (vendor: PaymentVendor) => Promise<void>;
}

function VendorDeleteModal({ vendor, onClose, onConfirmDelete }: VendorDeleteModalProps) {
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleDelete = async () => {
    setIsDeleting(true);
    setError(null);
    try {
      await onConfirmDelete(vendor);
      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal menghapus master vendor.';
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
          <h3 className="font-bold text-sm text-white">Hapus Master Vendor?</h3>
          <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
            Anda yakin ingin menghapus vendor{' '}
            <strong className="text-white">{vendor.company_name}</strong> ({vendor.payee_name})?
            Data pengajuan lama tidak akan terhapus.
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
            <span>Ya, Hapus Vendor</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function VendorModal({
  showAddModal,
  editingVendor,
  deletingVendor,
  onCloseAdd,
  onCloseEdit,
  onCloseDelete,
  onSubmitSave,
  onConfirmDelete,
}: VendorModalProps) {
  return (
    <>
      {showAddModal && (
        <VendorFormInner
          key="vendor-add"
          vendor={null}
          onClose={onCloseAdd}
          onSubmitSave={onSubmitSave}
        />
      )}

      {editingVendor && (
        <VendorFormInner
          key={`vendor-edit-${editingVendor.id}`}
          vendor={editingVendor}
          onClose={onCloseEdit}
          onSubmitSave={onSubmitSave}
        />
      )}

      {deletingVendor && (
        <VendorDeleteModal
          key={`vendor-delete-${deletingVendor.id}`}
          vendor={deletingVendor}
          onClose={onCloseDelete}
          onConfirmDelete={onConfirmDelete}
        />
      )}
    </>
  );
}
