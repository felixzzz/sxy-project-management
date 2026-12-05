'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  FileText,
  Loader2,
  Share2,
  Sun,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  DailySiteReport,
  ReportPhotoItem,
  WeatherTimelineItem,
} from '@/types/attendance';
import { formatDateID, formatDateTimeID, getDayNameID } from '@/lib/utils';

interface ReportHistoryTabProps {
  reports: DailySiteReport[];
  isLoadingReports: boolean;
  isAdmin: boolean;
  copiedWaId: string | null;
  onCopyWhatsApp: (report: DailySiteReport) => void;
  onShareWhatsApp: (report: DailySiteReport) => void;
  onEditReport: (report: DailySiteReport) => void;
}

function getReportPhotos(rep: DailySiteReport): ReportPhotoItem[] {
  if (Array.isArray(rep.photos) && rep.photos.length > 0) return rep.photos;
  if (Array.isArray(rep.documentation_photos) && rep.documentation_photos.length > 0) {
    return rep.documentation_photos;
  }
  if (rep.photo_url) {
    return [{ id: 'p1', url: rep.photo_url, caption: 'Dokumentasi Progres Fisik' }];
  }
  return [];
}

export function ReportHistoryTab({
  reports,
  isLoadingReports,
  isAdmin,
  copiedWaId,
  onCopyWhatsApp,
  onShareWhatsApp,
  onEditReport,
}: ReportHistoryTabProps) {
  const [zoomReport, setZoomReport] = useState<DailySiteReport | null>(null);
  const [zoomReportPhotoIndex, setZoomReportPhotoIndex] = useState<number>(0);

  if (isLoadingReports) {
    return (
      <div className="p-8 text-center space-y-2">
        <Loader2 className="w-6 h-6 animate-spin mx-auto text-amber-500" />
        <p className="text-xs text-slate-400">Memuat arsip laporan...</p>
      </div>
    );
  }

  if (reports.length === 0) {
    return (
      <div className="p-8 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
        <FileText className="w-8 h-8 text-slate-400 mx-auto" />
        <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
          Belum ada laporan harian
        </p>
        <p className="text-[11px] text-slate-500">
          Mulai input laporan harian pertama Anda.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-3">
        {reports.map((rep) => {
          const isCopied = copiedWaId === rep.id;
          const repPhotos = getReportPhotos(rep);

          return (
            <div
              key={rep.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800/80 p-4 shadow-xs space-y-3"
            >
              {/* Header Card */}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                      {rep.work_category || 'PEKERJAAN PERSIAPAN'}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                      {rep.work_hours || '08.00 - 17.00 WIB'}
                    </span>
                    {rep.updated_at && rep.updated_at !== rep.created_at && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border border-blue-500/30 flex items-center gap-1">
                        <Edit3 className="w-2.5 h-2.5" />
                        Diedit
                      </span>
                    )}
                  </div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white mt-1">
                    {rep.contractor_name || 'PT. BERCA BUANA SAKTI'}
                  </h4>
                  <div className="mt-1 space-y-0.5">
                    <p className="text-[11px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      Pekerjaan: Hari {rep.work_day_name || getDayNameID(rep.report_date)},{' '}
                      {formatDateID(rep.report_date || rep.created_at)}
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      Zona:{' '}
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {rep.zone_name}
                      </span>{' '}
                      • Pelapor: {rep.reporter?.full_name || 'Staff Lapangan'}
                    </p>
                    <div className="flex items-center gap-1.5 text-[9px] text-slate-400 font-mono pt-0.5">
                      <span>Input: {formatDateTimeID(rep.created_at)}</span>
                      {rep.updated_at && rep.updated_at !== rep.created_at && (
                        <span className="text-blue-600 dark:text-blue-400 font-medium">
                          • Update: {formatDateTimeID(rep.updated_at)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="text-[10px] font-mono font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 rounded-full border border-blue-500/20 block">
                    {rep.total_workers || 42} Orang Total
                  </span>
                  <span className="text-[9px] text-slate-400 block mt-0.5">
                    ({rep.staff_total || 17} Staff + {rep.manpower_total || 25} Manpower)
                  </span>
                </div>
              </div>

              {/* Uraian Pekerjaan Box */}
              <div className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800 space-y-1.5">
                <p className="font-bold text-[11px] text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Rincian Pekerjaan Selesai:
                </p>
                <pre className="font-sans whitespace-pre-wrap leading-relaxed text-[11px]">
                  {rep.work_completed}
                </pre>

                {rep.work_planned_tomorrow && (
                  <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700 text-blue-700 dark:text-blue-400 text-[11px] flex items-start gap-1.5">
                    <Clock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>Rencana Besok: {rep.work_planned_tomorrow}</span>
                  </div>
                )}

                {rep.obstacles && (
                  <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700 text-amber-700 dark:text-amber-400 text-[11px] flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>Kendala: {rep.obstacles}</span>
                  </div>
                )}

                {rep.weather_timeline && rep.weather_timeline.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700/80 text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                    <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Cuaca:</span>
                    {rep.weather_timeline.map((wt: WeatherTimelineItem, wIdx: number) => (
                      <span
                        key={wIdx}
                        className="font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 rounded text-[10px] text-slate-800 dark:text-slate-200"
                      >
                        {wt.time_range}: <strong>{wt.condition}</strong>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Galeri Multiple Foto Progres */}
              {repPhotos.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-amber-500" />
                      Foto Dokumentasi ({repPhotos.length} Foto)
                    </span>
                    <span className="text-[10px] text-slate-400">Klik untuk inspeksi</span>
                  </div>

                  <div
                    className={`grid gap-2 ${repPhotos.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}
                  >
                    {repPhotos.map((photo, pIdx) => (
                      <div
                        key={photo.id || pIdx}
                        onClick={() => {
                          setZoomReport(rep);
                          setZoomReportPhotoIndex(pIdx);
                        }}
                        className="group rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700/80 bg-slate-900 cursor-pointer flex flex-col hover:border-amber-500/40 transition-all shadow-xs"
                      >
                        <div className="relative aspect-video w-full overflow-hidden bg-black">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={photo.url}
                            alt={photo.caption || `Foto #${pIdx + 1}`}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end justify-between p-2">
                            <span className="text-[9px] font-bold text-amber-400 bg-black/60 px-1.5 py-0.5 rounded">
                              #{pIdx + 1}
                            </span>
                            <span className="text-[9px] font-bold text-white bg-black/60 px-1.5 py-0.5 rounded flex items-center gap-1">
                              <ZoomIn className="w-2.5 h-2.5" />
                              Inspeksi
                            </span>
                          </div>
                        </div>
                        {photo.caption && (
                          <div className="p-2 bg-slate-950 text-[10px] text-slate-300 line-clamp-2 leading-snug border-t border-slate-800">
                            {photo.caption}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Action WhatsApp & Edit Buttons */}
              <div className="pt-2 flex items-center gap-2">
                {isAdmin && (
                  <button
                    onClick={() => onEditReport(rep)}
                    className="py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                    title="Edit Laporan & Tanggal Backdate"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                )}

                <button
                  onClick={() => onCopyWhatsApp(rep)}
                  className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    isCopied
                      ? 'bg-emerald-600 text-white'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-100'
                  }`}
                >
                  {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{isCopied ? 'Tersalin!' : 'Salin Format WA'}</span>
                </button>

                <button
                  onClick={() => onShareWhatsApp(rep)}
                  className="py-2 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                  title="Buka Langsung di WhatsApp"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Kirim WA</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Inspeksi Carousel Foto Laporan */}
      {zoomReport && (() => {
        const repPhotos = getReportPhotos(zoomReport);
        const currentPhoto = repPhotos[zoomReportPhotoIndex] || repPhotos[0];

        return (
          <div className="fixed inset-0 z-50 bg-black/95 flex flex-col justify-between p-4 backdrop-blur-md animate-in fade-in duration-200">
            <div className="flex items-center justify-between text-white z-10 bg-slate-900/80 px-4 py-2.5 rounded-2xl border border-slate-800">
              <div>
                <h3 className="text-xs font-bold">
                  {zoomReport.work_category || zoomReport.zone_name}
                </h3>
                <p className="text-[10px] text-slate-400">
                  {zoomReport.contractor_name || 'PT. BERCA BUANA SAKTI'} •{' '}
                  {formatDateID(zoomReport.report_date)} • Foto {zoomReportPhotoIndex + 1} dari{' '}
                  {repPhotos.length}
                </p>
              </div>
              <button
                onClick={() => setZoomReport(null)}
                className="p-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative flex-1 flex items-center justify-center my-3 overflow-hidden rounded-2xl bg-black border border-slate-800">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={currentPhoto?.url || zoomReport.photo_url}
                alt={currentPhoto?.caption || 'Inspeksi Foto Dokumentasi'}
                className="max-h-full max-w-full object-contain"
              />

              {repPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setZoomReportPhotoIndex((prev) =>
                        prev > 0 ? prev - 1 : repPhotos.length - 1
                      )
                    }
                    className="absolute left-3 p-2 rounded-full bg-black/70 hover:bg-black text-white cursor-pointer transition-colors"
                    title="Foto Sebelumnya"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setZoomReportPhotoIndex((prev) =>
                        prev < repPhotos.length - 1 ? prev + 1 : 0
                      )
                    }
                    className="absolute right-3 p-2 rounded-full bg-black/70 hover:bg-black text-white cursor-pointer transition-colors"
                    title="Foto Berikutnya"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            <div className="bg-slate-900/90 text-white p-3.5 rounded-2xl border border-slate-800 text-xs space-y-2">
              {currentPhoto?.caption && (
                <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[11px] leading-snug">
                  <span className="font-bold text-amber-400 block text-[10px] uppercase">
                    Keterangan Foto #{zoomReportPhotoIndex + 1}:
                  </span>
                  {currentPhoto.caption}
                </div>
              )}

              {repPhotos.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto py-1">
                  {repPhotos.map((p, idx) => (
                    <button
                      key={p.id || idx}
                      onClick={() => setZoomReportPhotoIndex(idx)}
                      className={`w-12 h-10 rounded-lg overflow-hidden border-2 shrink-0 transition-all ${
                        zoomReportPhotoIndex === idx
                          ? 'border-amber-500 scale-105'
                          : 'border-slate-700 opacity-60 hover:opacity-100'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.url} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between pt-1 border-t border-slate-800 text-[11px]">
                <span className="text-slate-400">Total Tenaga Kerja:</span>
                <span className="font-mono font-bold text-amber-400">
                  {zoomReport.total_workers || 42} Orang ({zoomReport.staff_total || 17} Staff +{' '}
                  {zoomReport.manpower_total || 25} Manpower)
                </span>
              </div>

              <div className="pt-2 border-t border-slate-800 flex items-center gap-2">
                {isAdmin && (
                  <button
                    onClick={() => {
                      const target = zoomReport;
                      setZoomReport(null);
                      onEditReport(target);
                    }}
                    className="py-2 px-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl flex items-center justify-center gap-1.5 text-xs cursor-pointer shadow-xs"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                )}
                <button
                  onClick={() => onCopyWhatsApp(zoomReport)}
                  className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl flex items-center justify-center gap-1.5 text-xs cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Salin Format WhatsApp
                </button>
                <button
                  onClick={() => onShareWhatsApp(zoomReport)}
                  className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl flex items-center justify-center gap-1.5 text-xs cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}
