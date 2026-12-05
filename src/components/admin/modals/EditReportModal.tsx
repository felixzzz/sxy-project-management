'use client';

import React, { useState } from 'react';
import {
  ShieldCheck,
  X,
  AlertCircle,
  Trash2,
  Check,
  Loader2,
} from 'lucide-react';
import { DailySiteReport, WeatherCondition } from '@/types/attendance';
import { formatDateID, getDayNameID } from '@/lib/utils';

interface EditReportModalProps {
  editingReport: DailySiteReport | null;
  deletingReport: DailySiteReport | null;
  onCloseEdit: () => void;
  onCloseDelete: () => void;
  onRequestDelete: (report: DailySiteReport) => void;
  onConfirmDelete: (report: DailySiteReport) => Promise<void>;
  onSubmitEdit: (data: {
    reportDate: string;
    workDayName: string;
    workHours: string;
    zoneName: string;
    workCategory: string;
    workCompleted: string;
    workPlannedTomorrow: string;
    obstacles: string;
    weatherCondition: WeatherCondition;
    staffTotal: number;
    manpowerTotal: number;
  }) => Promise<void>;
}

export function EditReportModal({
  editingReport,
  deletingReport,
  onCloseEdit,
  onCloseDelete,
  onRequestDelete,
  onConfirmDelete,
  onSubmitEdit,
}: EditReportModalProps) {
  const initialDate =
    editingReport?.report_date ||
    (editingReport?.created_at ? editingReport.created_at.slice(0, 10) : '');

  const [reportDate, setReportDate] = useState<string>(initialDate);
  const [workDayName, setWorkDayName] = useState<string>(
    editingReport?.work_day_name || getDayNameID(initialDate)
  );
  const [workHours, setWorkHours] = useState<string>(
    editingReport?.work_hours || 'Jam 08.00 sd 17.00 WIB'
  );
  const [zoneName, setZoneName] = useState<string>(editingReport?.zone_name || '');
  const [workCategory, setWorkCategory] = useState<string>(
    editingReport?.work_category || 'PEKERJAAN PERSIAPAN'
  );
  const [workCompleted, setWorkCompleted] = useState<string>(
    editingReport?.work_completed || ''
  );
  const [workPlannedTomorrow, setWorkPlannedTomorrow] = useState<string>(
    editingReport?.work_planned_tomorrow || ''
  );
  const [obstacles, setObstacles] = useState<string>(editingReport?.obstacles || '');
  const [weatherCondition, setWeatherCondition] = useState<WeatherCondition>(
    editingReport?.weather_condition || 'sunny'
  );
  const [staffTotal, setStaffTotal] = useState<number>(editingReport?.staff_total || 17);
  const [manpowerTotal, setManpowerTotal] = useState<number>(
    editingReport?.manpower_total || 25
  );

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReport) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await onSubmitEdit({
        reportDate,
        workDayName,
        workHours,
        zoneName,
        workCategory,
        workCompleted,
        workPlannedTomorrow,
        obstacles,
        weatherCondition,
        staffTotal,
        manpowerTotal,
      });
      onCloseEdit();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal menyimpan perubahan laporan';
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDelete = async () => {
    if (!deletingReport) return;
    setIsSubmitting(true);
    setDeleteError(null);
    try {
      await onConfirmDelete(deletingReport);
      onCloseDelete();
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : 'Gagal menghapus laporan');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      {editingReport && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-amber-500/40 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-500">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Akses Administrator • Edit & Backdate Laporan</span>
                </div>
                <h3 className="font-bold text-sm text-white mt-0.5">
                  Edit Laporan #{editingReport.id.slice(0, 8)}
                </h3>
              </div>
              <button
                onClick={onCloseEdit}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="p-3 bg-rose-950/60 border border-rose-800 rounded-xl text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              {/* Backdate Tanggal Laporan */}
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                <label className="block text-xs font-bold text-amber-400">
                  📅 Tanggal Pekerjaan / Laporan (Bisa Backdate)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    required
                    value={reportDate}
                    onChange={(e) => {
                      setReportDate(e.target.value);
                      setWorkDayName(getDayNameID(e.target.value));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-amber-500/40 text-white font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <input
                    type="text"
                    required
                    value={workDayName}
                    onChange={(e) => setWorkDayName(e.target.value)}
                    placeholder="Nama Hari (contoh: Rabu)"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-amber-500/40 text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <p className="text-[10px] text-slate-400">
                  Diisi untuk tanggal berapa pekerjaan ini berlangsung. Waktu riwayat update sistem akan otomatis tercatat.
                </p>
              </div>

              {/* Zona, Waktu Kerja & Kategori */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-300 mb-1">Zona / Lokasi</label>
                  <input
                    type="text"
                    required
                    value={zoneName}
                    onChange={(e) => setZoneName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-300 mb-1">Waktu Kerja</label>
                  <input
                    type="text"
                    value={workHours}
                    onChange={(e) => setWorkHours(e.target.value)}
                    placeholder="Jam 08.00 sd 17.00 WIB"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-300 mb-1">Kategori Pekerjaan</label>
                <input
                  type="text"
                  required
                  value={workCategory}
                  onChange={(e) => setWorkCategory(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white uppercase focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
              </div>

              {/* Uraian Pekerjaan Selesai */}
              <div>
                <label className="block font-medium text-slate-300 mb-1">
                  Uraian Pekerjaan Selesai <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={4}
                  value={workCompleted}
                  onChange={(e) => setWorkCompleted(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-amber-500/40 resize-none"
                />
              </div>

              {/* Rencana Besok & Kendala */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-300 mb-1">Rencana Besok</label>
                  <textarea
                    rows={2}
                    value={workPlannedTomorrow}
                    onChange={(e) => setWorkPlannedTomorrow(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40 resize-none"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-300 mb-1">Kendala Lapangan</label>
                  <textarea
                    rows={2}
                    value={obstacles}
                    onChange={(e) => setObstacles(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40 resize-none"
                  />
                </div>
              </div>

              {/* Cuaca & Jumlah SDM */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-300 mb-1">Cuaca</label>
                  <select
                    value={weatherCondition}
                    onChange={(e) => setWeatherCondition(e.target.value as WeatherCondition)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  >
                    <option value="sunny">☀️ Cerah</option>
                    <option value="cloudy">⛅ Mendung</option>
                    <option value="rainy">🌧️ Hujan</option>
                    <option value="heavy_rain">⛈️ Hujan Lebat</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-300 mb-1">Staff BBS</label>
                  <input
                    type="number"
                    min="0"
                    value={staffTotal}
                    onChange={(e) => setStaffTotal(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-300 mb-1">Manpower</label>
                  <input
                    type="number"
                    min="0"
                    value={manpowerTotal}
                    onChange={(e) => setManpowerTotal(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40 font-mono"
                  />
                </div>
              </div>

              {/* Tombol Aksi */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    const target = editingReport;
                    onCloseEdit();
                    onRequestDelete(target);
                  }}
                  className="px-3 py-2 rounded-xl text-rose-400 hover:text-rose-300 hover:bg-rose-950/40 flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Laporan</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onCloseEdit}
                    className="px-3 py-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold rounded-xl flex items-center gap-1.5 shadow-md shadow-amber-500/20 cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    )}
                    <span>Simpan Perubahan Laporan</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: KONFIRMASI HAPUS LAPORAN */}
      {deletingReport && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-rose-500/30 rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-full bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto border border-rose-500/20">
              <Trash2 className="w-6 h-6" />
            </div>
            <div className="text-center">
              <h3 className="font-bold text-sm text-white">Hapus Laporan Proyek?</h3>
              <p className="text-xs text-slate-400 mt-1">
                Anda yakin ingin menghapus laporan <strong className="text-white">{deletingReport.zone_name}</strong> tanggal <strong className="text-white">{formatDateID(deletingReport.report_date || deletingReport.created_at)}</strong>? Aksi ini permanen.
              </p>
            </div>
            {deleteError && (
              <div className="p-2.5 bg-rose-950/60 border border-rose-800 rounded-xl text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                onClick={onCloseDelete}
                className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={handleDelete}
                disabled={isSubmitting}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md shadow-rose-950/40 cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                <span>Ya, Hapus Laporan</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
