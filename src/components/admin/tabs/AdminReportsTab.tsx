'use client';

import React from 'react';
import Image from 'next/image';
import {
  Sparkles,
  Printer,
  Download,
  CalendarDays,
  CalendarRange,
  UserCheck,
  ChevronLeft,
  ChevronRight,
  Calendar,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Eye,
} from 'lucide-react';
import { ProjectSite, UserProfile, AttendanceRecord } from '@/types/attendance';
import { formatDateID, formatTimeID, getAttendanceStatusLabel, isPunctualStatus } from '@/lib/utils';
import { SelectedPhotoData } from '../modals/PhotoLightboxModal';

export const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export function formatDuration(startIso?: string, endIso?: string | null): string {
  if (!startIso || !endIso) return '-';
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  const diffMs = Math.max(0, end - start);
  const totalMins = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${hours}j ${mins}m`;
}

interface AdminReportsTabProps {
  site: ProjectSite;
  user: UserProfile;
  currentPrintDate: string;
  reportSubTab: 'daily' | 'monthly' | 'staff';
  setReportSubTab: (tab: 'daily' | 'monthly' | 'staff') => void;
  reportDate: string;
  setReportDate: (date: string) => void;
  reportMonth: number;
  setReportMonth: (month: number) => void;
  reportYear: number;
  setReportYear: (year: number) => void;
  reportStaffId: string;
  setReportStaffId: (id: string) => void;
  profiles: UserProfile[];
  dailyStats: {
    total: number;
    presentCount: number;
    onTimeCount: number;
    lateCount: number;
    absentCount: number;
    rate: number;
  };
  dailyStaffRows: Array<{
    profile: UserProfile;
    attendance?: AttendanceRecord;
    status: AttendanceRecord['status'] | 'absent';
  }>;
  monthlyOverallStats: {
    totalLogs: number;
    onTimeRate: number;
    totalHours: number;
    activeStaffCount: number;
  };
  monthlyStaffSummary: Array<{
    staff: UserProfile;
    totalDays: number;
    onTimeDays: number;
    lateDays: number;
    durationStr: string;
    avgCheckInStr: string;
  }>;
  selectedStaffProfile: UserProfile | null;
  staffStats: {
    total: number;
    onTime: number;
    late: number;
    totalDurationStr: string;
  };
  selectedStaffRecords: AttendanceRecord[];
  handlePrint: () => void;
  handleExportDailyReport: () => void;
  handleExportMonthlyReport: () => void;
  handleExportStaffReport: () => void;
  setSelectedPhoto: (photo: SelectedPhotoData | string | null) => void;
}

export function AdminReportsTab({
  site,
  user,
  currentPrintDate,
  reportSubTab,
  setReportSubTab,
  reportDate,
  setReportDate,
  reportMonth,
  setReportMonth,
  reportYear,
  setReportYear,
  reportStaffId,
  setReportStaffId,
  profiles,
  dailyStats,
  dailyStaffRows,
  monthlyOverallStats,
  monthlyStaffSummary,
  selectedStaffProfile,
  staffStats,
  selectedStaffRecords,
  handlePrint,
  handleExportDailyReport,
  handleExportMonthlyReport,
  handleExportStaffReport,
  setSelectedPhoto,
}: AdminReportsTabProps) {
  return (
    <div className="space-y-6">
      {/* Header Card / Mode Switcher */}
      <div className="p-5 lg:p-6 rounded-2xl bg-slate-900/90 border border-amber-500/20 shadow-sm relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-amber-500 mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Modul Laporan & Rekapitulasi Presensi</span>
            </div>
            <h2 className="text-lg lg:text-xl font-black text-white tracking-tight">
              Laporan Kehadiran Yayasan Guang Ji
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Pusat analisis kehadiran tim proyek Sekolah Guang Ming. Pilih periode harian, bulanan, atau telusuri profil riwayat absensi personil staff.
            </p>
          </div>

          {/* Actions: Print & Export */}
          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            <button
              onClick={handlePrint}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-2 transition-all cursor-pointer"
              title="Cetak Dokumen atau Simpan sebagai PDF"
            >
              <Printer className="w-4 h-4 text-amber-400" />
              <span>Cetak / PDF</span>
            </button>

            {reportSubTab === 'daily' && (
              <button
                onClick={handleExportDailyReport}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-extrabold flex items-center gap-2 shadow-md shadow-amber-500/20 transition-all cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Export CSV Harian</span>
              </button>
            )}

            {reportSubTab === 'monthly' && (
              <button
                onClick={handleExportMonthlyReport}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-extrabold flex items-center gap-2 shadow-md shadow-amber-500/20 transition-all cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Export CSV Bulanan</span>
              </button>
            )}

            {reportSubTab === 'staff' && (
              <button
                onClick={handleExportStaffReport}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-extrabold flex items-center gap-2 shadow-md shadow-amber-500/20 transition-all cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Export CSV Staff</span>
              </button>
            )}
          </div>
        </div>

        {/* Sub-Tab Selector Pills */}
        <div className="mt-6 flex items-center gap-2 p-1.5 rounded-xl bg-slate-950/80 border border-slate-800 w-fit overflow-x-auto no-scrollbar">
          <button
            onClick={() => setReportSubTab('daily')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              reportSubTab === 'daily'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            <span>Rekap Harian</span>
          </button>

          <button
            onClick={() => setReportSubTab('monthly')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              reportSubTab === 'monthly'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <CalendarRange className="w-4 h-4" />
            <span>Rekap Bulanan</span>
          </button>

          <button
            onClick={() => setReportSubTab('staff')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              reportSubTab === 'staff'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>Rekap Per Staff</span>
          </button>
        </div>
      </div>

      {/* Printable Letterhead (Only visible during window.print()) */}
      <div className="hidden print:block mb-6 pb-4 border-b-2 border-slate-900 text-slate-950">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Image src="/logo.png" alt="Logo" width={56} height={56} className="w-14 h-14 object-contain" />
            <div>
              <h1 className="text-base font-black uppercase tracking-wider">Yayasan Guang Ji Indonesia</h1>
              <h2 className="text-sm font-bold">Proyek Pembangunan Sekolah Guang Ming Pusat</h2>
              <p className="text-xs text-slate-600">{site.address || 'Cengkareng, Jakarta Barat'}</p>
            </div>
          </div>
          <div className="text-right text-xs">
            <p className="font-bold">Laporan Resmi Sistem Presensi</p>
            <p className="text-slate-600">Dicetak: {currentPrintDate || '-'}</p>
            <p className="text-slate-600">Oleh: {user.full_name} ({user.role})</p>
          </div>
        </div>
      </div>

      {/* ====================================================== */}
      {/* SUB-VIEW 1: REKAP HARIAN */}
      {/* ====================================================== */}
      {reportSubTab === 'daily' && (
        <div className="space-y-6">
          {/* Date Controls & Filter */}
          <div className="bg-slate-900/90 p-4 rounded-2xl border border-amber-500/15 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-slate-400">Pilih Tanggal:</span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    const d = new Date(reportDate);
                    d.setDate(d.getDate() - 1);
                    setReportDate(d.toISOString().split('T')[0]);
                  }}
                  className="p-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 cursor-pointer"
                  title="Hari Sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <input
                  type="date"
                  value={reportDate}
                  onChange={(e) => setReportDate(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />

                <button
                  onClick={() => {
                    const d = new Date(reportDate);
                    d.setDate(d.getDate() + 1);
                    setReportDate(d.toISOString().split('T')[0]);
                  }}
                  className="p-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 cursor-pointer"
                  title="Hari Berikutnya"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <button
                onClick={() => setReportDate(new Date().toISOString().split('T')[0])}
                className="px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-amber-400 border border-slate-800 text-xs font-semibold cursor-pointer"
              >
                Hari Ini
              </button>

              <button
                onClick={() => {
                  const yest = new Date();
                  yest.setDate(yest.getDate() - 1);
                  setReportDate(yest.toISOString().split('T')[0]);
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 text-xs font-semibold cursor-pointer"
              >
                Kemarin
              </button>
            </div>

            <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
              <Calendar className="w-4 h-4" />
              <span>{formatDateID(reportDate + 'T00:00:00')}</span>
            </div>
          </div>

          {/* Daily Metric Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 lg:gap-4">
            <div className="p-4 rounded-2xl bg-slate-900/90 border border-amber-500/15">
              <div className="text-slate-400 text-xs font-medium">Total Personil</div>
              <div className="text-2xl font-black text-white mt-1">{dailyStats.total}</div>
              <div className="text-[11px] text-slate-500 mt-1">Personil terdaftar</div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900/90 border border-emerald-500/20">
              <div className="text-emerald-400 text-xs font-medium">Hadir Tepat Waktu</div>
              <div className="text-2xl font-black text-emerald-400 mt-1">{dailyStats.onTimeCount}</div>
              <div className="text-[11px] text-emerald-500/80 mt-1">Sebelum {site.work_start_time} WIB</div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900/90 border border-amber-500/20">
              <div className="text-amber-400 text-xs font-medium">Terlambat</div>
              <div className="text-2xl font-black text-amber-400 mt-1">{dailyStats.lateCount}</div>
              <div className="text-[11px] text-amber-500/80 mt-1">Melebihi toleransi ({site.late_tolerance_minutes}m)</div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900/90 border border-rose-500/20">
              <div className="text-rose-400 text-xs font-medium">Belum Presensi / Absen</div>
              <div className="text-2xl font-black text-rose-400 mt-1">{dailyStats.absentCount}</div>
              <div className="text-[11px] text-rose-500/80 mt-1">Tingkat kehadiran: {dailyStats.rate}%</div>
            </div>
          </div>

          {/* Daily Attendance Table */}
          <div className="bg-slate-900/90 rounded-2xl border border-amber-500/15 overflow-hidden shadow-sm">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-white">
                  Rincian Kehadiran Personil ({dailyStaffRows.length} Staff)
                </h3>
                <p className="text-xs text-slate-400">
                  Status presensi tanggal {formatDateID(reportDate + 'T00:00:00')}
                </p>
              </div>
              <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
                {dailyStats.presentCount} dari {dailyStats.total} Hadir
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-950/70 text-slate-400 font-semibold border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-3">Personil</th>
                    <th className="px-4 py-3">Jabatan</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Jam Masuk</th>
                    <th className="px-4 py-3">Jam Pulang</th>
                    <th className="px-4 py-3">Durasi</th>
                    <th className="px-4 py-3">Foto</th>
                    <th className="px-4 py-3">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {dailyStaffRows.map(({ profile: staff, attendance: att, status }) => (
                    <tr key={staff.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-full bg-amber-500/20 text-amber-400 font-bold flex items-center justify-center text-xs shrink-0">
                            {staff.full_name?.charAt(0) || 'S'}
                          </div>
                          <div>
                            <div className="font-bold text-white leading-tight">{staff.full_name}</div>
                            <div className="text-[10px] text-slate-500">{staff.email}</div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 font-medium text-slate-300">
                        {staff.job_position || '-'}
                      </td>

                      <td className="px-4 py-3.5">
                        {isPunctualStatus(status) ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[11px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{getAttendanceStatusLabel(status)}</span>
                          </span>
                        ) : status === 'late' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 text-[11px] font-bold">
                            <AlertCircle className="w-3 h-3" />
                            <span>Terlambat</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-400 border border-rose-500/30 text-[11px] font-bold">
                            <XCircle className="w-3 h-3" />
                            <span>Belum Presensi</span>
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        {att?.check_in_time ? (
                          <div>
                            <div className="font-mono font-bold text-white">
                              {formatTimeID(att.check_in_time)} WIB
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {Math.round(att.check_in_distance_meters)}m dari site
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-600 font-mono">--:--</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        {att?.check_out_time ? (
                          <div className="font-mono font-bold text-emerald-400">
                            {formatTimeID(att.check_out_time)} WIB
                          </div>
                        ) : att ? (
                          <span className="text-[11px] text-amber-400 font-medium">Sedang Bertugas</span>
                        ) : (
                          <span className="text-slate-600 font-mono">--:--</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 font-mono text-slate-300">
                        {att ? formatDuration(att.check_in_time, att.check_out_time) : '-'}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5">
                          {att?.check_in_photo_url ? (
                            <button
                              onClick={() =>
                                setSelectedPhoto({
                                  url: att.check_in_photo_url!,
                                  title: 'Foto Selfie Masuk (Clock In)',
                                  staffName: staff.full_name,
                                  time: `${formatTimeID(att.check_in_time)} WIB`,
                                  subtitle: `Presensi Masuk • Jarak: ${Math.round(
                                    att.check_in_distance_meters
                                  )}m`,
                                })
                              }
                              className="px-2 py-1 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/60 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                              title="Lihat Selfie Masuk (Clock In)"
                            >
                              <Eye className="w-3 h-3" />
                              <span>IN</span>
                            </button>
                          ) : (
                            <span className="text-slate-600">-</span>
                          )}

                          {att?.check_out_photo_url ? (
                            <button
                              onClick={() =>
                                setSelectedPhoto({
                                  url: att.check_out_photo_url!,
                                  title: 'Foto Selfie Pulang (Clock Out)',
                                  staffName: staff.full_name,
                                  time: att.check_out_time
                                    ? `${formatTimeID(att.check_out_time)} WIB`
                                    : undefined,
                                  subtitle: `Presensi Pulang • Jarak: ${
                                    att.check_out_distance_meters
                                      ? Math.round(att.check_out_distance_meters)
                                      : 0
                                  }m`,
                                })
                              }
                              className="px-2 py-1 rounded-lg bg-amber-950/60 hover:bg-amber-900/60 text-amber-400 border border-amber-500/30 text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                              title="Lihat Selfie Pulang (Clock Out)"
                            >
                              <Eye className="w-3 h-3" />
                              <span>OUT</span>
                            </button>
                          ) : null}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-slate-400 text-[11px] max-w-xs truncate">
                        {att?.notes || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================== */}
      {/* SUB-VIEW 2: REKAP BULANAN */}
      {/* ====================================================== */}
      {reportSubTab === 'monthly' && (
        <div className="space-y-6">
          {/* Month & Year Selectors */}
          <div className="bg-slate-900/90 p-4 rounded-2xl border border-amber-500/15 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-slate-400">Pilih Periode Bulan:</span>
              
              <select
                value={reportMonth}
                onChange={(e) => setReportMonth(parseInt(e.target.value, 10))}
                className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx}>{name}</option>
                ))}
              </select>

              <select
                value={reportYear}
                onChange={(e) => setReportYear(parseInt(e.target.value, 10))}
                className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              >
                {[2024, 2025, 2026, 2027].map((yr) => (
                  <option key={yr} value={yr}>{yr}</option>
                ))}
              </select>
            </div>

            <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
              <CalendarRange className="w-4 h-4" />
              <span>Periode: {MONTH_NAMES[reportMonth]} {reportYear}</span>
            </div>
          </div>

          {/* Monthly Metric Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 lg:gap-4">
            <div className="p-4 rounded-2xl bg-slate-900/90 border border-amber-500/15">
              <div className="text-slate-400 text-xs font-medium">Total Log Presensi</div>
              <div className="text-2xl font-black text-white mt-1">{monthlyOverallStats.totalLogs}</div>
              <div className="text-[11px] text-slate-500 mt-1">Pencatatan bulan ini</div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900/90 border border-emerald-500/20">
              <div className="text-emerald-400 text-xs font-medium">Ketepatan Waktu</div>
              <div className="text-2xl font-black text-emerald-400 mt-1">{monthlyOverallStats.onTimeRate}%</div>
              <div className="text-[11px] text-emerald-500/80 mt-1">Presensi on-time</div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900/90 border border-blue-500/20">
              <div className="text-blue-400 text-xs font-medium">Akumulasi Jam Kerja</div>
              <div className="text-2xl font-black text-blue-400 mt-1">{monthlyOverallStats.totalHours} Jam</div>
              <div className="text-[11px] text-blue-500/80 mt-1">Total kontribusi tim</div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900/90 border border-purple-500/20">
              <div className="text-purple-400 text-xs font-medium">Personil Aktif</div>
              <div className="text-2xl font-black text-purple-400 mt-1">{monthlyOverallStats.activeStaffCount}</div>
              <div className="text-[11px] text-purple-500/80 mt-1">Terdata di database</div>
            </div>
          </div>

          {/* Monthly Summary Table */}
          <div className="bg-slate-900/90 rounded-2xl border border-amber-500/15 overflow-hidden shadow-sm">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-white">
                  Rekapitulasi Kehadiran Karyawan - {MONTH_NAMES[reportMonth]} {reportYear}
                </h3>
                <p className="text-xs text-slate-400">Ringkasan performa kehadiran dan total jam kerja setiap staff</p>
              </div>
              <span className="text-xs text-slate-400">
                {monthlyStaffSummary.length} Personil Terdata
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-950/70 text-slate-400 font-semibold border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-3">No</th>
                    <th className="px-4 py-3">Nama Staff</th>
                    <th className="px-4 py-3">Jabatan</th>
                    <th className="px-4 py-3 text-center">Hari Hadir</th>
                    <th className="px-4 py-3 text-center">Tepat Waktu</th>
                    <th className="px-4 py-3 text-center">Terlambat</th>
                    <th className="px-4 py-3">Total Jam Kerja</th>
                    <th className="px-4 py-3">Rata-rata Masuk</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {monthlyStaffSummary.map((item, idx) => (
                    <tr key={item.staff.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="px-4 py-3.5 text-slate-500 font-mono">{idx + 1}</td>
                      <td className="px-4 py-3.5 font-bold text-white">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-amber-500/20 text-amber-400 text-[10px] font-bold flex items-center justify-center">
                            {item.staff.full_name?.charAt(0) || 'S'}
                          </div>
                          <span>{item.staff.full_name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-300">{item.staff.job_position || '-'}</td>
                      <td className="px-4 py-3.5 text-center font-bold text-white">
                        <span className="px-2 py-0.5 rounded-full bg-slate-800 font-mono">
                          {item.totalDays} hari
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-center font-bold text-emerald-400 font-mono">
                        {item.onTimeDays}
                      </td>
                      <td className="px-4 py-3.5 text-center font-bold text-amber-400 font-mono">
                        {item.lateDays}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-slate-200">{item.durationStr}</td>
                      <td className="px-4 py-3.5 font-mono text-slate-400">{item.avgCheckInStr}</td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          onClick={() => {
                            setReportStaffId(item.staff.id);
                            setReportSubTab('staff');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 hover:text-white text-[11px] font-semibold border border-slate-700 cursor-pointer"
                        >
                          Detail Staff ➔
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================== */}
      {/* SUB-VIEW 3: REKAP PER STAFF */}
      {/* ====================================================== */}
      {reportSubTab === 'staff' && (
        <div className="space-y-6">
          {/* Staff Selector */}
          <div className="bg-slate-900/90 p-4 rounded-2xl border border-amber-500/15 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 max-w-md">
              <label className="text-xs font-bold text-slate-400 shrink-0">Pilih Personil:</label>
              <select
                value={reportStaffId}
                onChange={(e) => setReportStaffId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.job_position || 'Staff'})
                  </option>
                ))}
              </select>
            </div>

            <div className="text-xs text-slate-400">
              Menampilkan seluruh riwayat presensi yang terekam
            </div>
          </div>

          {/* Staff Info Card & Metrics */}
          {selectedStaffProfile && (
            <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900/90 to-slate-950 border border-amber-500/20 shadow-md">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-amber-500 to-emerald-600 p-0.5 shadow-md">
                    <div className="w-full h-full rounded-2xl bg-slate-950 flex items-center justify-center text-xl font-black text-amber-400">
                      {selectedStaffProfile.full_name?.charAt(0) || 'S'}
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-extrabold text-white">
                        {selectedStaffProfile.full_name}
                      </h3>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 uppercase font-bold border border-amber-500/30">
                        {selectedStaffProfile.role}
                      </span>
                    </div>
                    <p className="text-xs text-amber-400/90 font-medium mt-0.5">
                      {selectedStaffProfile.job_position || 'Staff Lapangan Sekolah Guang Ming'}
                    </p>
                    <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-1">
                      <span>📧 {selectedStaffProfile.email || '-'}</span>
                      <span>📞 {selectedStaffProfile.phone_number || '-'}</span>
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-[11px] text-slate-400">Status Akun</div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-xs font-bold mt-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    Aktif Bekerja
                  </span>
                </div>
              </div>

              {/* 4 Staff Personal KPI Metric Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4">
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800/80">
                  <div className="text-slate-400 text-[11px]">Total Presensi</div>
                  <div className="text-xl font-black text-white mt-0.5">{staffStats.total} Log</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/70 border border-emerald-500/20">
                  <div className="text-emerald-400 text-[11px]">Tepat Waktu</div>
                  <div className="text-xl font-black text-emerald-400 mt-0.5">{staffStats.onTime} Kali</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/70 border border-amber-500/20">
                  <div className="text-amber-400 text-[11px]">Terlambat</div>
                  <div className="text-xl font-black text-amber-400 mt-0.5">{staffStats.late} Kali</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/70 border border-blue-500/20">
                  <div className="text-blue-400 text-[11px]">Total Jam Kerja</div>
                  <div className="text-xl font-black text-blue-400 mt-0.5">{staffStats.totalDurationStr}</div>
                </div>
              </div>
            </div>
          )}

          {/* Staff History Table */}
          <div className="bg-slate-900/90 rounded-2xl border border-amber-500/15 overflow-hidden shadow-sm">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-sm text-white">
                  Riwayat Catatan Absensi Lengkap ({selectedStaffRecords.length} Record)
                </h4>
                <p className="text-xs text-slate-400">
                  Daftar kronologis jam masuk, jam pulang, dan jarak verifikasi
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-950/70 text-slate-400 font-semibold border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Jam Masuk</th>
                    <th className="px-4 py-3">Jarak Masuk</th>
                    <th className="px-4 py-3">Jam Pulang</th>
                    <th className="px-4 py-3">Durasi</th>
                    <th className="px-4 py-3">Foto</th>
                    <th className="px-4 py-3">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {selectedStaffRecords.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-8 text-slate-500 text-xs">
                        Belum ada data absensi tercatat untuk personil ini.
                      </td>
                    </tr>
                  ) : (
                    selectedStaffRecords.map((att) => (
                      <tr key={att.id} className="hover:bg-slate-800/40 transition-colors">
                        <td className="px-4 py-3.5 font-bold text-white">
                          {formatDateID(att.check_in_time)}
                        </td>

                        <td className="px-4 py-3.5">
                          {isPunctualStatus(att.status) ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>{getAttendanceStatusLabel(att.status)}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 text-[10px] font-bold">
                              <AlertCircle className="w-3 h-3" />
                              <span>{getAttendanceStatusLabel(att.status)}</span>
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 font-mono font-bold text-white">
                          {formatTimeID(att.check_in_time)} WIB
                        </td>

                        <td className="px-4 py-3.5 font-mono text-slate-400">
                          {Math.round(att.check_in_distance_meters)} m
                        </td>

                        <td className="px-4 py-3.5 font-mono text-slate-300">
                          {att.check_out_time ? `${formatTimeID(att.check_out_time)} WIB` : '-'}
                        </td>

                        <td className="px-4 py-3.5 font-mono text-slate-300">
                          {formatDuration(att.check_in_time, att.check_out_time)}
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-1.5">
                            {att.check_in_photo_url ? (
                              <button
                                onClick={() =>
                                  setSelectedPhoto({
                                    url: att.check_in_photo_url!,
                                    title: 'Foto Selfie Masuk (Clock In)',
                                    staffName: selectedStaffProfile?.full_name,
                                    time: `${formatTimeID(att.check_in_time)} WIB`,
                                    subtitle: `Tanggal: ${formatDateID(
                                      att.check_in_time
                                    )} • Jarak: ${Math.round(att.check_in_distance_meters)}m`,
                                  })
                                }
                                className="px-2 py-1 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/60 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                title="Lihat Selfie Masuk (Clock In)"
                              >
                                <Eye className="w-3 h-3" />
                                <span>IN</span>
                              </button>
                            ) : (
                              <span className="text-slate-600">-</span>
                            )}

                            {att.check_out_photo_url ? (
                              <button
                                onClick={() =>
                                  setSelectedPhoto({
                                    url: att.check_out_photo_url!,
                                    title: 'Foto Selfie Pulang (Clock Out)',
                                    staffName: selectedStaffProfile?.full_name,
                                    time: att.check_out_time
                                      ? `${formatTimeID(att.check_out_time)} WIB`
                                      : undefined,
                                    subtitle: `Tanggal: ${
                                      att.check_out_time ? formatDateID(att.check_out_time) : '-'
                                    } • Jarak: ${
                                      att.check_out_distance_meters
                                        ? Math.round(att.check_out_distance_meters)
                                        : 0
                                    }m`,
                                  })
                                }
                                className="px-2 py-1 rounded-lg bg-amber-950/60 hover:bg-amber-900/60 text-amber-400 border border-amber-500/30 text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                title="Lihat Selfie Pulang (Clock Out)"
                              >
                                <Eye className="w-3 h-3" />
                                <span>OUT</span>
                              </button>
                            ) : null}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 text-slate-400 text-[11px] max-w-xs truncate">
                          {att.notes || '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
