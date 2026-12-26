'use client';

import React, { useEffect, useRef, useState, useCallback, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import {
  Printer,
  X,
  Pencil,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  FileText,
  Paperclip,
} from 'lucide-react';
import {
  DEFAULT_PAYMENT_APPROVER_NAME,
  DEFAULT_PAYMENT_APPROVER_TITLE,
  DEFAULT_SUPERIOR_NAME,
  type PaymentApplication,
  type PaymentAttachmentFile,
  type PaymentStorageProvider,
} from '@/types/payment';
import {
  buildUsagePrintLines,
  formatRupiahVoucher,
  getPaymentStatusMeta,
  padToFixedBoxes,
  splitDateTo6Boxes,
  splitDateTo8Boxes,
} from '@/lib/payment-utils';

function formatHeaderDate(dateStr?: string | null): string {
  const b = splitDateTo8Boxes(dateStr);
  if (!b[0]) return '';
  return `${b[0]}${b[1]}/${b[2]}${b[3]}/${b[4]}${b[5]}${b[6]}${b[7]}`;
}

function formatShortDate(dateStr?: string | null): string {
  const b = splitDateTo6Boxes(dateStr);
  if (!b[0]) return '';
  return `${b[0]}${b[1]}/${b[2]}${b[3]}/${b[4]}${b[5]}`;
}

function TickBoxes({
  chars,
  boxClass = 'w-[17px] h-[19px] text-[10.5px]',
}: {
  chars: string[];
  boxClass?: string;
}) {
  return (
    <span className="inline-flex items-end border-b border-black shrink-0">
      {chars.map((char, idx) => (
        <span
          key={idx}
          className={`inline-flex items-center justify-center border-l border-black last:border-r font-bold leading-none text-black uppercase ${boxClass}`}
        >
          {char || '\u00A0'}
        </span>
      ))}
    </span>
  );
}

function VoucherCheckmark({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function getProviderBadgeMeta(provider: PaymentStorageProvider): {
  label: string;
  className: string;
} {
  switch (provider) {
    case 'supabase':
      return {
        label: 'Supabase',
        className: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
      };
    case 'gdrive':
      return {
        label: 'GDrive',
        className: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
      };
    case 'gdrive_link':
      return {
        label: 'Drive Link',
        className: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
      };
    case 'mock':
    default:
      return {
        label: 'Mock',
        className: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
      };
  }
}

export interface PaymentApplicationPaperProps {
  application: PaymentApplication;
  className?: string;
}

/**
 * Formulir cetak resmi 1 halaman A4 portrait:
 * Yayasan Guang Ji — PAYMENT APPLICATION / PERMOHONAN PEMBAYARAN
 */
export function PaymentApplicationPaper({
  application,
  className = '',
}: PaymentApplicationPaperProps) {
  const companyCodeBoxes = padToFixedBoxes(application.company_code, 4);
  const dateBoxes = splitDateTo8Boxes(application.application_date);
  const costCenterBoxes = padToFixedBoxes(application.cost_center_code, 7);
  const projectNoBoxes = padToFixedBoxes(application.project_no, 7);
  const accountingDateBoxes = splitDateTo6Boxes(application.accounting_verified_date);
  const cashierDateBoxes = splitDateTo6Boxes(application.cashier_date);
  const receivedDateBoxes = splitDateTo6Boxes(application.received_date);

  const usageLines = buildUsagePrintLines(
    application.usage_description,
    application.bank_name,
    application.bank_account_no,
    application.bank_account_holder
  );

  const effectiveDateFormatted = formatHeaderDate(application.effective_date);
  const requestApprovedDateFormatted = formatShortDate(application.request_approved_date);
  const paymentApprovedDateFormatted = formatShortDate(application.payment_approved_date);

  const paymentType = application.payment_type;

  return (
    <div
      className={`bg-white text-black font-['Times_New_Roman',Times,Georgia,serif] leading-tight w-full max-w-[210mm] mx-auto p-[8mm] sm:p-[10mm] print:p-0 print:max-w-none select-text ${className}`}
      style={{
        printColorAdjust: 'exact',
        WebkitPrintColorAdjust: 'exact',
      }}
    >
      {/* HEADER ROW (3 sections: Document Info ~52%, Title ~28%, Logo ~20%) */}
      <div className="flex items-stretch gap-2 mb-2.5">
        {/* Left: Document metadata table (~52%) */}
        <div className="w-[52%] shrink-0">
          <table className="w-full h-full border-collapse border border-black text-black">
            <tbody>
              <tr>
                <td className="border border-black px-2 py-1.5 w-[38%] align-middle text-[12.5px] whitespace-nowrap">
                  Document No.
                </td>
                <td className="border border-black px-2 py-1.5 align-middle text-center font-bold text-[15px] tracking-wide whitespace-nowrap">
                  {application.document_no || '\u00A0'}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 align-middle text-[10.5px] whitespace-nowrap">
                  Effective Date
                </td>
                <td className="border border-black px-2 py-1 align-middle text-center text-[10.5px]">
                  {effectiveDateFormatted || '\u00A0'}
                </td>
              </tr>
              <tr>
                <td className="border border-black px-2 py-1 align-middle text-[10.5px] whitespace-nowrap">
                  Revision
                </td>
                <td className="border border-black px-2 py-1 align-middle text-center text-[10.5px]">
                  {application.revision ?? 1}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Center: Official title (~28%) */}
        <div className="w-[28%] shrink-0 flex flex-col items-center justify-center text-center px-1">
          <div className="font-bold uppercase text-[18px] leading-[1.08] tracking-tight">
            PAYMENT
            <br />
            APPLICATION
          </div>
          <div className="text-[9.5px] uppercase tracking-[0.02em] mt-1">
            PERMOHONAN PEMBAYARAN
          </div>
        </div>

        {/* Right: Yayasan Guang Ji Logo (~20%) */}
        <div className="w-[20%] shrink-0 flex flex-col items-center justify-center text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="Logo Guang Ji"
            className="w-[72px] h-[72px] object-contain mx-auto block"
          />
          <div className="font-bold text-[11px] tracking-[0.08em] leading-none mt-0.5 uppercase">
            GUANG JI
          </div>
        </div>
      </div>

      {/* MAIN BOXED GRID */}
      <div className="border-[1.5px] border-black w-full">
        {/* ROW 1: Company (~40%), Location (~27%), Date (~33%) + Cost Center sub-row */}
        <div className="flex border-b border-black">
          {/* Company (~40%) */}
          <div className="w-[40%] border-r border-black px-2 pt-1.5 pb-1 flex flex-col justify-between min-h-[82px]">
            <div>
              <div className="text-[10.5px] leading-[1.15]">Company</div>
              <div className="text-[9px] italic leading-[1.1] text-neutral-800">
                Perusahaan
              </div>
              <div className="mt-1 font-bold text-[12px] leading-snug break-words">
                {application.company_name || '\u00A0'}
              </div>
            </div>
            <div className="flex items-end justify-end gap-1.5 pt-1">
              <div className="text-right leading-[1.05]">
                <div className="text-[9.5px]">Code</div>
                <div className="text-[8.5px] italic text-neutral-800">Kode</div>
              </div>
              <TickBoxes chars={companyCodeBoxes} boxClass="w-[17px] h-[19px] text-[10.5px]" />
            </div>
          </div>

          {/* Right side (~60%): Location + Date stacked above Cost Center Code */}
          <div className="w-[60%] flex flex-col">
            {/* Top sub-row: Location (45% of 60% = 27%) + Date (55% of 60% = 33%) */}
            <div className="flex border-b border-black flex-1 min-h-[48px]">
              <div className="w-[45%] border-r border-black px-1.5 pt-1.5 pb-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-baseline gap-1 flex-wrap">
                    <span className="text-[10.5px] leading-[1.1]">Location</span>
                    <span className="text-[8.5px] italic text-neutral-800">Lokasi</span>
                  </div>
                  <div className="text-[11px] font-semibold leading-tight mt-0.5 break-words">
                    {application.location_name || '\u00A0'}
                  </div>
                </div>
                <div className="flex items-end gap-1.5 mt-0.5">
                  <div className="leading-[1.05] shrink-0">
                    <span className="text-[9px]">Code</span>{' '}
                    <span className="text-[8px] italic text-neutral-800">Kode</span>
                  </div>
                  <div className="flex-1 border-b border-black text-[10px] font-bold text-center leading-none pb-[1px] min-h-[13px]">
                    {application.location_code || '\u00A0'}
                  </div>
                </div>
              </div>

              <div className="w-[55%] px-1.5 pt-1.5 pb-1 flex flex-col justify-between">
                <div className="leading-[1.1]">
                  <span className="text-[10px]">Date (dd/mm/yy)</span>{' '}
                  <span className="text-[8.5px] italic text-neutral-800">
                    Tanggal(hr/bl/th)
                  </span>
                </div>
                <div className="flex justify-end pt-1">
                  <TickBoxes chars={dateBoxes} boxClass="w-[16px] h-[19px] text-[10.5px]" />
                </div>
              </div>
            </div>

            {/* Bottom sub-row: Cost Center Code (Bearer) */}
            <div className="flex items-end justify-between gap-2 px-2 py-1 min-h-[34px]">
              <div className="leading-[1.1]">
                <div className="text-[10px]">Cost Center Code (Bearer)</div>
                <div className="text-[8.5px] italic text-neutral-800">
                  Kode Pusat Biaya
                </div>
              </div>
              <TickBoxes chars={costCenterBoxes} boxClass="w-[17px] h-[19px] text-[10.5px]" />
            </div>
          </div>
        </div>

        {/* ROW 2: Payee (~40%), ID/Ext (~27%), Project No (~33%) */}
        <div className="flex border-b border-black min-h-[54px]">
          <div className="w-[40%] border-r border-black px-2 py-1.5 flex flex-col justify-between">
            <div className="leading-[1.1]">
              <div className="text-[10.5px]">Payee</div>
              <div className="text-[8.5px] italic text-neutral-800">Penerima</div>
            </div>
            <div className="font-bold text-[12px] leading-snug mt-0.5 break-words">
              {application.payee_name || '\u00A0'}
            </div>
          </div>

          <div className="w-[27%] border-r border-black flex flex-col">
            <div className="flex-1 border-b border-black px-1.5 py-0.5 flex items-end justify-between gap-1">
              <div className="leading-[1.05] shrink-0">
                <div className="text-[9.5px]">ID No.</div>
                <div className="text-[8px] italic text-neutral-800">NIK</div>
              </div>
              <div className="text-[10.5px] font-semibold text-right break-all leading-tight">
                {application.payee_id_no || '\u00A0'}
              </div>
            </div>
            <div className="flex-1 px-1.5 py-0.5 flex items-end justify-between gap-1">
              <div className="leading-[1.05] shrink-0">
                <div className="text-[9.5px]">Ext. No.</div>
                <div className="text-[8px] italic text-neutral-800">No. pesawat</div>
              </div>
              <div className="text-[10.5px] font-semibold text-right break-all leading-tight">
                {application.payee_ext_no || '\u00A0'}
              </div>
            </div>
          </div>

          <div className="w-[33%] px-1.5 py-1 flex flex-col justify-between">
            <div className="flex items-baseline justify-between gap-1 leading-[1.1]">
              <div>
                <span className="text-[10px]">Project No.</span>{' '}
                <span className="text-[8.5px] italic text-neutral-800">No. Proyek</span>
              </div>
            </div>
            <div className="flex items-end justify-between gap-1 pt-1">
              <span className="text-[9.5px] font-semibold whitespace-nowrap pb-[2px]">
                Act ID.
              </span>
              <TickBoxes chars={projectNoBoxes} boxClass="w-[16px] h-[19px] text-[10px]" />
            </div>
          </div>
        </div>

        {/* ROW 3: Applicant (~40%), ID/Ext (~27%), Number of Evidences (~33%) */}
        <div className="flex border-b border-black min-h-[54px]">
          <div className="w-[40%] border-r border-black px-2 py-1.5 flex flex-col justify-between">
            <div className="leading-[1.1]">
              <div className="text-[10.5px]">Applicant</div>
              <div className="text-[8.5px] italic text-neutral-800">Pemohon</div>
            </div>
            <div className="font-bold text-[12px] leading-snug mt-0.5 break-words">
              {application.applicant_name || '\u00A0'}
            </div>
          </div>

          <div className="w-[27%] border-r border-black flex flex-col">
            <div className="flex-1 border-b border-black px-1.5 py-0.5 flex items-end justify-between gap-1">
              <div className="leading-[1.05] shrink-0">
                <div className="text-[9.5px]">ID No.</div>
                <div className="text-[8px] italic text-neutral-800">NIK</div>
              </div>
              <div className="text-[10.5px] font-semibold text-right break-all leading-tight">
                {application.applicant_id_no || '\u00A0'}
              </div>
            </div>
            <div className="flex-1 px-1.5 py-0.5 flex items-end justify-between gap-1">
              <div className="leading-[1.05] shrink-0">
                <div className="text-[9.5px]">Ext. No.</div>
                <div className="text-[8px] italic text-neutral-800">No. pesawat</div>
              </div>
              <div className="text-[10.5px] font-semibold text-right break-all leading-tight">
                {application.applicant_ext_no || '\u00A0'}
              </div>
            </div>
          </div>

          <div className="w-[33%] px-1.5 py-1 flex flex-col justify-between">
            <div className="leading-[1.1]">
              <div className="text-[10px]">Number of Evidences</div>
              <div className="text-[8.5px] italic text-neutral-800">
                Jumlah bukti slip
              </div>
            </div>
            <div className="text-center font-bold text-[13px] pb-0.5">
              {application.number_of_evidences > 0
                ? application.number_of_evidences
                : '\u00A0'}
            </div>
          </div>
        </div>

        {/* ROW 4: Usage Left (~56%) | Amount Right (~44%) */}
        <div className="flex border-b border-black">
          {/* Usage (~56%) */}
          <div className="w-[56%] border-r border-black px-2 py-2 flex gap-2">
            <div className="w-[54px] shrink-0 pt-0.5 leading-[1.15]">
              <div className="text-[11px]">Usage</div>
              <div className="text-[8.5px] italic text-neutral-800">Keperluan</div>
            </div>
            <div className="flex-1 min-w-0 flex flex-col justify-between gap-[3px]">
              {usageLines.map((line, idx) => (
                <div
                  key={idx}
                  className="border-b border-black min-h-[21px] text-[10.5px] leading-[1.2] flex items-end pb-[1px] px-1 break-words"
                >
                  {line || '\u00A0'}
                </div>
              ))}
            </div>
          </div>

          {/* Amount Right (~44%) */}
          <div className="w-[44%] flex flex-col">
            {/* Top: For Payment */}
            <div className="flex-1 border-b border-black px-2.5 py-2 flex flex-col justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <span className="w-6 h-6 border border-black shrink-0 inline-flex items-center justify-center bg-white mt-0.5">
                  {application.is_for_payment ? (
                    <VoucherCheckmark className="w-4 h-4 text-black" />
                  ) : null}
                </span>
                <div className="leading-[1.15]">
                  <div className="text-[11.5px] font-semibold">For Payment</div>
                  <div className="text-[8.5px] italic text-neutral-800">
                    (untuk Permohonan Pembayaran)
                  </div>
                </div>
              </div>
              <div className="flex items-end gap-2">
                <div className="leading-[1.05] shrink-0">
                  <div className="text-[10.5px]">Amount</div>
                  <div className="text-[8.5px] italic text-neutral-800">Jumlah</div>
                </div>
                <div className="flex-1 border-b border-black text-center font-bold text-[12.5px] pb-[1px] px-1 min-h-[20px] tabular-nums">
                  {application.is_for_payment
                    ? formatRupiahVoucher(application.payment_amount)
                    : '\u00A0'}
                </div>
              </div>
            </div>

            {/* Bottom: For Write-off Advances */}
            <div className="flex-1 px-2.5 py-2 flex flex-col justify-between gap-1.5">
              <div className="flex items-start gap-2.5">
                <span className="w-6 h-6 border border-black shrink-0 inline-flex items-center justify-center bg-white mt-0.5">
                  {application.is_write_off_advance ? (
                    <VoucherCheckmark className="w-4 h-4 text-black" />
                  ) : null}
                </span>
                <div className="leading-[1.15]">
                  <div className="text-[11px] font-semibold">
                    For Write-off Advances
                  </div>
                  <div className="text-[8.5px] italic text-neutral-800">
                    (Untuk Penghapusbukuan Pinjaman)
                  </div>
                </div>
              </div>
              <div className="flex items-end gap-1.5">
                <span className="text-[9.5px] whitespace-nowrap shrink-0">
                  Advance No.{' '}
                  <span className="italic text-[8px] text-neutral-800">
                    ( No. Pinjaman )
                  </span>
                </span>
                <span className="flex-1 border-b border-black text-[10.5px] font-semibold px-1 min-h-[16px] text-center">
                  {application.is_write_off_advance
                    ? application.advance_no || '\u00A0'
                    : '\u00A0'}
                </span>
              </div>
              <div className="flex items-end gap-2">
                <div className="leading-[1.05] shrink-0">
                  <div className="text-[10.5px]">Amount</div>
                  <div className="text-[8.5px] italic text-neutral-800">Jumlah</div>
                </div>
                <div className="flex-1 border-b border-black text-center font-bold text-[12px] pb-[1px] px-1 min-h-[19px] tabular-nums">
                  {application.is_write_off_advance
                    ? formatRupiahVoucher(application.write_off_amount)
                    : '\u00A0'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ROW 5: Type of Payment / Jenis Pembayaran */}
        <div className="border-b border-black px-2 py-2">
          <div className="leading-[1.1] mb-1.5">
            <span className="text-[10.5px] font-semibold">Type of Payment</span>{' '}
            <span className="text-[8.5px] italic text-neutral-800">
              Jenis Pembayaran
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap print:flex-nowrap">
            {/* 1. Cash / Tunai */}
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="w-[22px] h-[30px] border border-black shrink-0 inline-flex items-center justify-center">
                {paymentType === 'cash' ? (
                  <VoucherCheckmark className="w-4 h-4 text-black" />
                ) : null}
              </span>
              <div className="leading-[1.15]">
                <div className="text-[10.5px]">Cash</div>
                <div className="text-[8.5px] italic text-neutral-800">Tunai</div>
              </div>
            </div>

            {/* 2. Cheque/Giro No. */}
            <div className="flex items-center gap-1.5 flex-1 min-w-[115px]">
              <span className="w-[22px] h-[30px] border border-black shrink-0 inline-flex items-center justify-center">
                {paymentType === 'cheque_giro' ? (
                  <VoucherCheckmark className="w-4 h-4 text-black" />
                ) : null}
              </span>
              <div className="leading-[1.15] flex-1 min-w-0">
                <div className="text-[10px] whitespace-nowrap">Cheque/Giro No.</div>
                <div className="border-b border-black text-[9.5px] font-semibold min-h-[14px] px-0.5 leading-none pb-[1px] truncate">
                  {application.cheque_giro_no || '\u00A0'}
                </div>
              </div>
            </div>

            {/* 3. Letter Transfer */}
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="w-[22px] h-[30px] border border-black shrink-0 inline-flex items-center justify-center">
                {paymentType === 'letter_transfer' ? (
                  <VoucherCheckmark className="w-4 h-4 text-black" />
                ) : null}
              </span>
              <div className="leading-[1.15]">
                <div className="text-[10px]">Letter</div>
                <div className="text-[9.5px]">Transfer</div>
              </div>
            </div>

            {/* 4. Telegraphic Transfer */}
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="w-[22px] h-[30px] border border-black shrink-0 inline-flex items-center justify-center">
                {paymentType === 'telegraphic_transfer' ? (
                  <VoucherCheckmark className="w-4 h-4 text-black" />
                ) : null}
              </span>
              <div className="leading-[1.15]">
                <div className="text-[10px]">Telegraphic</div>
                <div className="text-[9.5px]">Transfer</div>
              </div>
            </div>

            {/* 5. Others */}
            <div className="flex items-center gap-1.5 flex-1 min-w-[95px]">
              <span className="w-[22px] h-[30px] border border-black shrink-0 inline-flex items-center justify-center">
                {paymentType === 'others' ? (
                  <VoucherCheckmark className="w-4 h-4 text-black" />
                ) : null}
              </span>
              <div className="leading-[1.15] flex-1 min-w-0">
                <div className="text-[10px]">Others,</div>
                <div className="border-b border-black text-[9.5px] font-semibold min-h-[14px] px-0.5 leading-none pb-[1px] truncate">
                  {application.payment_type_other || '\u00A0'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ROW 6: Section Bar — REQUEST APPROVAL */}
        <div className="border-b border-black bg-neutral-50/70 print:bg-neutral-50 px-2 py-1">
          <span className="font-bold italic uppercase text-[11px] tracking-wide">
            REQUEST APPROVAL
          </span>{' '}
          <span className="italic uppercase text-[9px] text-neutral-800">
            (PERSETUJUAN PERMOHONAN)
          </span>
        </div>

        {/* ROW 7: 4 Columns — Approved by, Superior, Applicant, Accounting Verification */}
        <div className="flex border-b border-black min-h-[136px]">
          {/* Approved by (~25%) */}
          <div className="w-[25%] border-r border-black px-2 py-1.5 flex flex-col justify-between">
            <div className="leading-[1.1]">
              <div className="text-[10.5px]">Approved by</div>
              <div className="text-[8.5px] italic text-neutral-800">
                Disetujui Oleh
              </div>
            </div>
            <div className="mt-auto">
              {application.request_approved_by ? (
                <div className="text-center text-[10.5px] font-semibold mb-1.5 break-words">
                  {application.request_approved_by}
                </div>
              ) : null}
              <div className="flex items-end gap-1.5">
                <div className="leading-[1.05] shrink-0">
                  <div className="text-[9.5px]">Date</div>
                  <div className="text-[8px] italic text-neutral-800">Tanggal</div>
                </div>
                <div className="flex-1 border-b border-black text-center text-[10px] font-semibold pb-[1px] min-h-[15px]">
                  {requestApprovedDateFormatted || '\u00A0'}
                </div>
              </div>
            </div>
          </div>

          {/* Superior (~24%) */}
          <div className="w-[24%] border-r border-black px-2 py-1.5 flex flex-col justify-between">
            <div className="text-center text-[10.5px] leading-[1.1]">Superior</div>
            <div className="text-center text-[10.5px] font-semibold pt-2 break-words">
              {application.superior_name || DEFAULT_SUPERIOR_NAME}
            </div>
          </div>

          {/* Applicant (~24%) */}
          <div className="w-[24%] border-r border-black px-2 py-1.5 flex flex-col justify-between">
            <div className="text-center leading-[1.1]">
              <div className="text-[10.5px]">Applicant</div>
              <div className="text-[8.5px] italic text-neutral-800">Pemohon</div>
            </div>
            <div className="text-center text-[10.5px] font-semibold pt-2 break-words">
              {application.applicant_name || '\u00A0'}
            </div>
          </div>

          {/* Accounting Verification (~27%) */}
          <div className="w-[27%] px-1.5 py-1.5 flex flex-col justify-between">
            <div className="text-center leading-[1.1]">
              <div className="text-[10px]">Accounting Verification</div>
              <div className="text-[8.5px] italic text-neutral-800">
                Verifikasi oleh Akunting
              </div>
            </div>
            <div className="mt-auto">
              {application.accounting_verified_by ? (
                <div className="text-center text-[9.5px] font-semibold mb-1 break-words">
                  {application.accounting_verified_by}
                </div>
              ) : null}
              <div className="flex items-end justify-between gap-1">
                <div className="leading-[1.05] shrink-0">
                  <div className="text-[9px]">Date</div>
                  <div className="text-[7.5px] italic text-neutral-800">Tanggal</div>
                </div>
                <TickBoxes
                  chars={accountingDateBoxes}
                  boxClass="w-[16px] h-[18px] text-[10px]"
                />
              </div>
            </div>
          </div>
        </div>

        {/* ROW 8: Section Bar — PAYMENT APPROVAL */}
        <div className="border-b border-black bg-neutral-50/70 print:bg-neutral-50 px-2 py-1">
          <span className="font-bold italic uppercase text-[11px] tracking-wide">
            PAYMENT APPROVAL
          </span>{' '}
          <span className="italic uppercase text-[9px] text-neutral-800">
            ( PERSETUJUAN PEMBAYARAN )
          </span>
        </div>

        {/* ROW 9: 3 Columns — Approved by wide (~48%), Cashier (~26%), Received by (~26%) */}
        <div className="flex min-h-[150px]">
          {/* Left wide cell (~48%) */}
          <div className="w-[48%] border-r border-black px-2 py-1.5 flex flex-col justify-between">
            <div className="leading-[1.1]">
              <div className="text-[10.5px]">Approved by</div>
              <div className="text-[8.5px] italic text-neutral-800">
                Disetujui Oleh
              </div>
            </div>
            <div className="flex items-end justify-between gap-3 pt-2">
              <div className="flex items-end gap-1.5 w-[42%]">
                <div className="leading-[1.05] shrink-0">
                  <div className="text-[9.5px]">Date</div>
                  <div className="text-[8px] italic text-neutral-800">Tanggal</div>
                </div>
                <div className="flex-1 border-b border-black text-center text-[10px] font-semibold pb-[1px] min-h-[15px]">
                  {paymentApprovedDateFormatted || '\u00A0'}
                </div>
              </div>
              <div className="text-center min-w-[140px] flex-1">
                <div className="font-bold text-[12px] underline decoration-[1.2px] underline-offset-2 leading-snug break-words">
                  {application.payment_approved_by || DEFAULT_PAYMENT_APPROVER_NAME}
                </div>
                <div className="font-bold text-[10.5px] leading-snug mt-0.5 break-words">
                  {application.payment_approved_title || DEFAULT_PAYMENT_APPROVER_TITLE}
                </div>
              </div>
            </div>
          </div>

          {/* Cashier (~26%) */}
          <div className="w-[26%] border-r border-black px-1.5 py-1.5 flex flex-col justify-between">
            <div className="text-center leading-[1.1]">
              <div className="text-[10.5px]">Cashier</div>
              <div className="text-[8.5px] italic text-neutral-800">Kasir</div>
            </div>
            <div className="mt-auto">
              {application.cashier_name ? (
                <div className="text-center text-[9.5px] font-semibold mb-1 break-words">
                  {application.cashier_name}
                </div>
              ) : null}
              <div className="flex items-end justify-between gap-1">
                <div className="leading-[1.05] shrink-0">
                  <div className="text-[9px]">Date</div>
                  <div className="text-[7.5px] italic text-neutral-800">Tanggal</div>
                </div>
                <TickBoxes
                  chars={cashierDateBoxes}
                  boxClass="w-[16px] h-[18px] text-[10px]"
                />
              </div>
            </div>
          </div>

          {/* Received by (~26%) */}
          <div className="w-[26%] px-1.5 py-1.5 flex flex-col justify-between">
            <div className="text-center leading-[1.1]">
              <div className="text-[10.5px]">Received by</div>
              <div className="text-[8.5px] italic text-neutral-800">
                Diterima oleh
              </div>
            </div>
            <div className="mt-auto">
              {application.received_by_name ? (
                <div className="text-center text-[9.5px] font-semibold mb-1 break-words">
                  {application.received_by_name}
                </div>
              ) : null}
              <div className="flex items-end justify-between gap-1">
                <div className="leading-[1.05] shrink-0">
                  <div className="text-[9px]">Date</div>
                  <div className="text-[7.5px] italic text-neutral-800">Tanggal</div>
                </div>
                <TickBoxes
                  chars={receivedDateBoxes}
                  boxClass="w-[16px] h-[18px] text-[10px]"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export interface PaymentApplicationPrintModalProps {
  application: PaymentApplication | null;
  onClose: () => void;
  onEdit?: (app: PaymentApplication) => void;
}

const emptySubscribe = () => () => {};

/**
 * Modal pratinjau & cetak voucher Payment Application ke 1 halaman A4 portrait.
 * Menggunakan portal ke document.body agar CSS @media print dapat mengisolasi
 * tepat 1 halaman tanpa konten dashboard atau halaman kosong tambahan.
 */
export function PaymentApplicationPrintModal({
  application,
  onClose,
  onEdit,
}: PaymentApplicationPrintModalProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [zoomMode, setZoomMode] = useState<'fit' | 'actual'>('fit');
  const printFallbackTimerRef = useRef<number | null>(null);

  const clearPrintState = useCallback(() => {
    document.body.classList.remove('printing-payment-voucher');
    if (printFallbackTimerRef.current !== null) {
      window.clearTimeout(printFallbackTimerRef.current);
      printFallbackTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!application) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleAfterPrint = () => {
      clearPrintState();
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('afterprint', handleAfterPrint);
      clearPrintState();
    };
  }, [application, onClose, clearPrintState]);

  const handlePrint = useCallback(() => {
    clearPrintState();
    document.body.classList.add('printing-payment-voucher');
    printFallbackTimerRef.current = window.setTimeout(() => {
      clearPrintState();
    }, 60000);
    window.requestAnimationFrame(() => {
      window.print();
    });
  }, [clearPrintState]);

  if (!mounted || !application) return null;

  const statusMeta = getPaymentStatusMeta(application.status);
  const invoiceFiles: PaymentAttachmentFile[] = Array.isArray(application.invoice_files)
    ? application.invoice_files
    : [];
  const evidenceFiles: PaymentAttachmentFile[] = Array.isArray(application.evidence_files)
    ? application.evidence_files
    : [];
  const hasAttachments = invoiceFiles.length > 0 || evidenceFiles.length > 0;

  return createPortal(
    <div
      className="payment-voucher-modal-portal fixed inset-0 z-[100] flex flex-col bg-slate-950/90 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau Cetak ${application.document_no}`}
    >
      {/* Top dark slate toolbar (hidden when printing) */}
      <div className="no-print shrink-0 bg-slate-900 border-b border-slate-700/80 text-slate-100">
        <div className="px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono font-bold text-sm sm:text-base text-amber-400 tracking-wide">
                  {application.document_no}
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusMeta.badgeClass}`}
                >
                  {statusMeta.label}
                </span>
              </div>
              <p className="text-xs text-slate-400 truncate max-w-[340px] sm:max-w-[520px] mt-0.5">
                {application.payee_name} • {formatRupiahVoucher(application.payment_amount)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Zoom toggle */}
            <button
              type="button"
              onClick={() => setZoomMode((prev) => (prev === 'fit' ? 'actual' : 'fit'))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600/80 transition cursor-pointer"
              title="Ubah skala pratinjau"
            >
              {zoomMode === 'fit' ? (
                <>
                  <ZoomIn className="w-3.5 h-3.5" />
                  <span>100%</span>
                </>
              ) : (
                <>
                  <ZoomOut className="w-3.5 h-3.5" />
                  <span>Fit</span>
                </>
              )}
            </button>

            {onEdit ? (
              <button
                type="button"
                onClick={() => onEdit(application)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600/80 transition cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-sm transition cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak / Simpan PDF (A4)</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 border border-transparent hover:border-slate-700 transition cursor-pointer"
              aria-label="Tutup pratinjau cetak"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Attached Invoice Digital & Bukti Slip quick-open links */}
        {hasAttachments ? (
          <div className="px-4 py-2 bg-slate-800/70 border-t border-slate-700/60 flex items-center gap-3 overflow-x-auto text-xs">
            {invoiceFiles.length > 0 ? (
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="inline-flex items-center gap-1 text-slate-400 font-medium">
                  <FileText className="w-3.5 h-3.5 text-amber-400" />
                  Invoice Digital:
                </span>
                {invoiceFiles.map((file) => {
                  const badge = getProviderBadgeMeta(file.provider);
                  return (
                    <a
                      key={file.id}
                      href={file.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-900/90 hover:bg-slate-700/90 border border-slate-600/70 text-slate-200 transition max-w-[220px]"
                    >
                      <span className="truncate">{file.name}</span>
                      <span
                        className={`px-1 py-0 rounded text-[10px] font-semibold border shrink-0 ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                    </a>
                  );
                })}
              </div>
            ) : null}

            {evidenceFiles.length > 0 ? (
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="inline-flex items-center gap-1 text-slate-400 font-medium">
                  <Paperclip className="w-3.5 h-3.5 text-sky-400" />
                  Bukti Slip:
                </span>
                {evidenceFiles.map((file) => {
                  const badge = getProviderBadgeMeta(file.provider);
                  return (
                    <a
                      key={file.id}
                      href={file.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-900/90 hover:bg-slate-700/90 border border-slate-600/70 text-slate-200 transition max-w-[220px]"
                    >
                      <span className="truncate">{file.name}</span>
                      <span
                        className={`px-1 py-0 rounded text-[10px] font-semibold border shrink-0 ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                    </a>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Scrollable clean gray preview backdrop */}
      <div
        className="payment-voucher-backdrop flex-1 overflow-auto bg-slate-600/80 p-4 sm:p-6 md:p-8"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          className={`payment-voucher-print-root bg-white shadow-2xl mx-auto origin-top print:shadow-none print:transform-none ${
            zoomMode === 'actual'
              ? 'w-[210mm]'
              : 'w-full max-w-[210mm] sm:scale-[0.95] lg:scale-100'
          }`}
        >
          <PaymentApplicationPaper application={application} />
        </div>
      </div>
    </div>,
    document.body
  );
}
