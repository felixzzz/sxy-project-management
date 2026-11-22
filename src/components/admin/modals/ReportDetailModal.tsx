'use client';

import React from 'react';
import Image from 'next/image';
import {
  X,
  Pencil,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Copy,
  Share2,
} from 'lucide-react';
import { DailySiteReport } from '@/types/attendance';
import { formatDateID, formatDateTimeID, generateWhatsAppReportText } from '@/lib/utils';

interface ReportDetailModalProps {
  report: DailySiteReport | null;
  photoIndex: number;
  setPhotoIndex: React.Dispatch<React.SetStateAction<number>>;
  onClose: () => void;
  onEdit: (report: DailySiteReport) => void;
  onCopyWA: (text: string) => void;
}

export function ReportDetailModal({
  report,
  photoIndex,
  setPhotoIndex,
  onClose,
  onEdit,
  onCopyWA,
}: ReportDetailModalProps) {
  if (!report) return null;

  const adminReportPhotos =
    Array.isArray(report.photos) && report.photos.length > 0
      ? report.photos
      : Array.isArray(report.documentation_photos) &&
        report.documentation_photos.length > 0
      ? report.documentation_photos
      : report.photo_url
      ? [{ id: 'p1', url: report.photo_url, caption: 'Dokumentasi Lapangan' }]
      : [];

  const currentAdminPhoto = adminReportPhotos[photoIndex] || adminReportPhotos[0];

  return (
    <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col items-center justify-between p-4 animate-in fade-in duration-200">
      <div className="w-full max-w-3xl flex items-center justify-between text-white z-10 bg-slate-900/90 px-4 py-3 rounded-2xl border border-slate-800">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-400 border border-amber-500/30">
              {report.zone_name}
            </span>
            <span className="text-xs font-bold text-white flex items-center gap-1 font-mono">
              📅 {formatDateID(report.report_date || report.created_at)}
            </span>
            <span className="text-[10px] text-slate-400">
              (Input: {formatDateTimeID(report.created_at)} WIB)
            </span>
            {report.updated_at && report.updated_at !== report.created_at && (
              <span className="text-[10px] font-bold text-amber-400 bg-amber-500/15 px-2 py-0.5 rounded-md border border-amber-500/30">
                Diupdate: {formatDateTimeID(report.updated_at)} WIB
              </span>
            )}
            {adminReportPhotos.length > 1 && (
              <span className="text-[10px] font-bold bg-blue-600/80 text-white px-2 py-0.5 rounded-md">
                Foto {photoIndex + 1} dari {adminReportPhotos.length}
              </span>
            )}
          </div>
          <h3 className="text-sm font-bold mt-1 text-white">
            {report.reporter?.full_name} ({report.reporter?.job_position})
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onEdit(report)}
            className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md shadow-amber-500/20 cursor-pointer"
            title="Edit Laporan & Backdate"
          >
            <Pencil className="w-3.5 h-3.5 text-slate-950" />
            <span>Edit Laporan</span>
          </button>
          <button
            onClick={onClose}
            className="p-2 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="relative flex-1 max-w-3xl w-full flex items-center justify-center my-3 overflow-hidden rounded-2xl bg-black border border-slate-800">
        {currentAdminPhoto?.url ? (
          currentAdminPhoto.url.startsWith('data:') ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={currentAdminPhoto.url}
              alt={currentAdminPhoto.caption || 'Inspeksi Foto Dokumentasi'}
              className="max-h-full max-w-full object-contain"
            />
          ) : (
            <Image
              src={currentAdminPhoto.url}
              alt={currentAdminPhoto.caption || 'Inspeksi Foto Dokumentasi'}
              fill
              unoptimized
              className="object-contain"
            />
          )
        ) : null}

        {/* Tombol Carousel Navigasi Foto */}
        {adminReportPhotos.length > 1 && (
          <>
            <button
              type="button"
              onClick={() =>
                setPhotoIndex((prev) =>
                  prev > 0 ? prev - 1 : adminReportPhotos.length - 1
                )
              }
              className="absolute left-3 p-2.5 rounded-full bg-black/70 hover:bg-black text-white cursor-pointer transition-colors shadow-lg z-10"
              title="Foto Sebelumnya"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() =>
                setPhotoIndex((prev) =>
                  prev < adminReportPhotos.length - 1 ? prev + 1 : 0
                )
              }
              className="absolute right-3 p-2.5 rounded-full bg-black/70 hover:bg-black text-white cursor-pointer transition-colors shadow-lg z-10"
              title="Foto Berikutnya"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
      </div>

      <div className="w-full max-w-3xl bg-slate-900/90 text-white p-4 rounded-2xl border border-slate-800 text-xs space-y-2.5">
        {/* Keterangan Foto Aktif */}
        {currentAdminPhoto?.caption && (
          <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs leading-snug">
            <span className="font-bold text-amber-400 block text-[10px] uppercase tracking-wider mb-0.5">
              Keterangan Foto #{photoIndex + 1}:
            </span>
            {currentAdminPhoto.caption}
          </div>
        )}

        {/* Thumbnail carousel jika foto > 1 */}
        {adminReportPhotos.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto py-1">
            {adminReportPhotos.map((p, idx) => (
              <button
                key={p.id || idx}
                onClick={() => setPhotoIndex(idx)}
                className={`w-14 h-10 rounded-lg overflow-hidden border-2 shrink-0 transition-all cursor-pointer relative ${
                  photoIndex === idx
                    ? 'border-amber-500 scale-105'
                    : 'border-slate-700 opacity-60 hover:opacity-100'
                }`}
              >
                {p.url.startsWith('data:') ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.url} alt="" className="w-full h-full object-cover" />
                ) : (
                  <Image src={p.url} alt="" fill unoptimized className="object-cover" />
                )}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between pb-2 border-b border-slate-800">
          <span className="text-amber-400 font-bold uppercase tracking-wider text-[11px]">
            {report.contractor_name || 'PT. BERCA BUANA SAKTI'}
          </span>
          <span className="font-mono text-blue-400 font-bold">
            Total SDM: {report.total_workers || 42} Orang ({report.staff_total || 17} Staff + {report.manpower_total || 25} Manpower)
          </span>
        </div>
        <div>
          <span className="font-semibold text-slate-400 uppercase tracking-wider text-[10px] block mb-0.5">
            {report.work_category || 'Rincian Pekerjaan Selesai'}:
          </span>
          <pre className="font-sans whitespace-pre-wrap text-white leading-relaxed text-[11px] max-h-24 overflow-y-auto">
            {report.work_completed}
          </pre>
        </div>
        {report.work_planned_tomorrow && (
          <div>
            <span className="font-semibold text-slate-400 text-[10px]">Rencana Besok:</span>
            <p className="text-slate-300 mt-0.5">{report.work_planned_tomorrow}</p>
          </div>
        )}
        {report.obstacles && (
          <div className="pt-1.5 border-t border-slate-800 text-rose-400 flex items-start gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Kendala Lapangan: {report.obstacles}</span>
          </div>
        )}
        <div className="pt-2 flex items-center justify-between gap-2">
          <button
            onClick={() => {
              const waText = generateWhatsAppReportText(report);
              navigator.clipboard.writeText(waText);
              onCopyWA('Format Laporan WhatsApp berhasil disalin ke clipboard!');
            }}
            className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl flex items-center justify-center gap-1.5 text-xs cursor-pointer shadow-sm"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Salin Format WhatsApp (BBS & Guang Ming)</span>
          </button>
          <button
            onClick={() => {
              const waText = generateWhatsAppReportText(report);
              window.open(`https://wa.me/?text=${encodeURIComponent(waText)}`, '_blank');
            }}
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl flex items-center justify-center gap-1.5 text-xs cursor-pointer border border-slate-700"
            title="Kirim ke WhatsApp Langsung"
          >
            <Share2 className="w-4 h-4 text-emerald-400" />
          </button>
        </div>
      </div>
    </div>
  );
}
