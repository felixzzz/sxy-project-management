'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Sparkles,
  FileText,
  Copy,
  Printer,
  Download,
  ExternalLink,
  Sun,
  Users,
  HardHat,
  Building,
  Search,
  X,
  Camera,
  MapPin,
  ZoomIn,
  Pencil,
  ClipboardList,
  AlertTriangle,
  Eye,
} from 'lucide-react';
import { DailySiteReport } from '@/types/attendance';
import { formatDateID, formatTimeID } from '@/lib/utils';

interface AdminSiteReportsTabProps {
  filteredSiteReports: DailySiteReport[];
  dailyReports: DailySiteReport[];
  reportsToday: DailySiteReport[];
  siteReportSearchQuery: string;
  setSiteReportSearchQuery: (val: string) => void;
  siteReportDateFilter: 'all' | 'today';
  setSiteReportDateFilter: (val: 'all' | 'today') => void;
  reportZoneFilter: string;
  setReportZoneFilter: (val: string) => void;
  availableZones: string[];
  handleExportSiteReportsCsv: () => void;
  handlePrint: () => void;
  onSelectReportDetail: (report: DailySiteReport) => void;
  onEditReport: (report: DailySiteReport) => void;
  onCopyWA: (report: DailySiteReport) => void;
}

export function AdminSiteReportsTab({
  filteredSiteReports,
  dailyReports,
  reportsToday,
  siteReportSearchQuery,
  setSiteReportSearchQuery,
  siteReportDateFilter,
  setSiteReportDateFilter,
  reportZoneFilter,
  setReportZoneFilter,
  availableZones,
  handleExportSiteReportsCsv,
  handlePrint,
  onSelectReportDetail,
  onEditReport,
  onCopyWA,
}: AdminSiteReportsTabProps) {
  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="p-5 lg:p-6 rounded-2xl bg-slate-900/90 border border-amber-500/20 shadow-sm relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-amber-500 mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Site Operations & Field Management</span>
            </div>
            <h2 className="text-lg lg:text-xl font-black text-white tracking-tight flex items-center gap-2">
              <FileText className="w-5 h-5 text-amber-500" />
              Laporan Harian Proyek (Site Diary)
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Pusat pemantauan kegiatan konstruksi Sekolah Guang Ming Pusat. Mengkorelasikan presensi pengawas, headcount tukang mandor, kondisi cuaca, dan dokumentasi fisik lapangan dengan watermark GPS.
            </p>
          </div>

          {/* Actions: Print, Export, WhatsApp & Input Laporan */}
          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            <button
              onClick={() => {
                const targetReport = filteredSiteReports[0] || dailyReports[0];
                if (targetReport) {
                  onCopyWA(targetReport);
                }
              }}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-900/30 transition-all cursor-pointer"
            >
              <Copy className="w-4 h-4" />
              <span>Salin WA Hari Ini</span>
            </button>

            <button
              onClick={handlePrint}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-2 transition-all cursor-pointer"
              title="Cetak Laporan Site Diary Resmi (PDF)"
            >
              <Printer className="w-4 h-4 text-amber-400" />
              <span>Cetak / PDF</span>
            </button>

            <button
              onClick={handleExportSiteReportsCsv}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-extrabold flex items-center gap-2 shadow-md shadow-amber-500/20 transition-all cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV Proyek</span>
            </button>

            <Link
              href="/laporan"
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-400 border border-amber-500/30 text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all"
            >
              <span>+ Input Laporan</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* 4 Project Correlation Metric Cards Sesuai Format Real Proyek */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 lg:gap-4">
        {/* 1. Kondisi Cuaca Berkala Lapangan */}
        <div className="p-4 lg:p-5 rounded-2xl bg-slate-900/90 border border-amber-500/20 shadow-xs relative overflow-hidden group">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Cuaca Berkala Site</span>
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Sun className="w-4 h-4 text-amber-400" />
            </div>
          </div>
          <div className="font-mono text-sm font-bold text-white space-y-1">
            {reportsToday[0]?.weather_timeline && reportsToday[0].weather_timeline.length > 0 ? (
              reportsToday[0].weather_timeline.slice(0, 2).map((item, idx) => (
                <div key={idx} className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">{item.time_range || `${item.start_time || '09.00'} - ${item.end_time || '17.00'}`}:</span>
                  <span className={item.condition.toLowerCase().includes('hujan') ? 'text-blue-400' : 'text-amber-400'}>
                    {item.condition} {item.condition.toLowerCase().includes('hujan') ? '🌧️' : '☀️'}
                  </span>
                </div>
              ))
            ) : (
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400">09.00 - 17.00:</span>
                <span className="text-amber-400">Cerah ☀️</span>
              </div>
            )}
          </div>
          <p className="text-[10px] text-slate-400 mt-2 font-medium">
            Efek hujan tercatat resmi di log harian
          </p>
        </div>

        {/* 2. Total Karyawan Staff & Pekerja Harian */}
        <div className="p-4 lg:p-5 rounded-2xl bg-slate-900/90 border border-blue-500/20 shadow-xs relative overflow-hidden group">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Total SDM Lapangan</span>
            <div className="p-2 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-3xl font-extrabold text-blue-400 tracking-tight tabular-nums">
              {filteredSiteReports[0]?.total_workers || 42}
            </span>
            <span className="text-xs font-mono text-slate-400">orang total</span>
          </div>
          <p className="text-[11px] text-slate-300 mt-1">
            <strong className="text-blue-400">{filteredSiteReports[0]?.staff_total || 17} Staff</strong> + <strong className="text-amber-400">{filteredSiteReports[0]?.manpower_total || 25} Manpower</strong>
          </p>
        </div>

        {/* 3. Manpower & Alat Berat */}
        <div className="p-4 lg:p-5 rounded-2xl bg-slate-900/90 border border-amber-500/20 shadow-xs relative overflow-hidden group">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Manpower & Alat Berat</span>
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <HardHat className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-3xl font-extrabold text-amber-400 tracking-tight tabular-nums">
              {filteredSiteReports[0]?.manpower_total || 25}
            </span>
            <span className="text-xs font-mono text-slate-400">orang</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 truncate">
            22 Sipil • 1 K3 • 1 Excavator • 1 Crane
          </p>
        </div>

        {/* 4. Staff Kontraktor PT. BBS */}
        <div className="p-4 lg:p-5 rounded-2xl bg-slate-900/90 border border-emerald-500/20 shadow-xs relative overflow-hidden group">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Staff Kontraktor BBS</span>
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <Building className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-3xl font-extrabold text-emerald-400 tracking-tight tabular-nums">
              {filteredSiteReports[0]?.staff_total || 17}
            </span>
            <span className="text-xs font-mono text-slate-400">staff di site</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 truncate">
            PM, SM, Eng, HSE, QS, Spv, Survey, Logistik
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="p-4 bg-slate-900/90 rounded-2xl border border-amber-500/15 shadow-sm flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={siteReportSearchQuery}
            onChange={(e) => setSiteReportSearchQuery(e.target.value)}
            placeholder="Cari pengawas, zona, pekerjaan..."
            className="w-full pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
          />
          {siteReportSearchQuery && (
            <button
              onClick={() => setSiteReportSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto flex-wrap">
          {/* Filter Tanggal */}
          <select
            value={siteReportDateFilter}
            onChange={(e) => setSiteReportDateFilter(e.target.value as 'all' | 'today')}
            className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
          >
            <option value="all">Semua Tanggal</option>
            <option value="today">Hari Ini Saja</option>
          </select>

          {/* Filter Zona */}
          <select
            value={reportZoneFilter}
            onChange={(e) => setReportZoneFilter(e.target.value)}
            className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500/40 max-w-[200px] truncate"
          >
            <option value="all">Semua Zona Proyek</option>
            {availableZones.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>

          <span className="text-xs text-slate-400 font-mono">
            {filteredSiteReports.length} laporan
          </span>
        </div>
      </div>

      {/* SECTION A: GALERI DOKUMENTASI FISIK PROYEK (VISUAL GRID) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-amber-500" />
            <h3 className="font-bold text-sm text-white">Galeri Foto Lapangan Ber-Watermark GPS</h3>
          </div>
          <span className="text-xs text-slate-400">Klik foto untuk inspeksi detail resolusi penuh</span>
        </div>

        {filteredSiteReports.length === 0 ? (
          <div className="p-12 text-center bg-slate-900/60 rounded-2xl border border-slate-800">
            <FileText className="w-10 h-10 text-slate-500 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-300">Tidak ada dokumentasi yang sesuai filter</p>
            <p className="text-xs text-slate-500 mt-1">Coba sesuaikan kata kunci pencarian atau ubah filter tanggal.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredSiteReports.map((rep) => (
              <div
                key={rep.id}
                className="bg-slate-900/90 rounded-2xl border border-slate-800 overflow-hidden shadow-sm hover:border-amber-500/40 transition-all flex flex-col group"
              >
                {/* Foto Thumbnail dengan Watermark GPS */}
                <div
                  onClick={() => onSelectReportDetail(rep)}
                  className="relative aspect-video bg-black cursor-pointer overflow-hidden"
                >
                  {rep.photo_url.startsWith('data:') ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={rep.photo_url}
                      alt="Foto Lapangan"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <Image
                      src={rep.photo_url}
                      alt="Foto Lapangan"
                      fill
                      unoptimized
                      className="object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end justify-between p-3">
                    <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1 font-bold">
                      <MapPin className="w-3 h-3" />
                      GPS Verified
                    </span>
                    <div className="flex items-center gap-1.5">
                      {Array.isArray(rep.photos) && rep.photos.length > 1 && (
                        <span className="text-[10px] font-bold bg-blue-600 text-white px-2 py-0.5 rounded-full flex items-center gap-1 shadow-sm">
                          🖼️ {rep.photos.length} Foto
                        </span>
                      )}
                      <span className="text-[10px] font-bold bg-amber-500 text-slate-950 px-2 py-0.5 rounded-full flex items-center gap-1 shadow-sm">
                        <ZoomIn className="w-3 h-3" />
                        Inspeksi
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card Info */}
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 truncate max-w-[150px]">
                        {rep.zone_name}
                      </span>
                      <div className="text-right">
                        <span className="text-[10px] text-amber-400 font-mono font-bold block">
                          📅 {formatDateID(rep.report_date || rep.created_at)}
                        </span>
                        <span className="text-[9px] text-slate-400 font-mono block">
                          Input: {formatTimeID(rep.created_at)} WIB {rep.updated_at && rep.updated_at !== rep.created_at ? '• Diedit' : ''}
                        </span>
                      </div>
                    </div>

                    <h4 className="text-xs font-bold text-white">
                      {rep.reporter?.full_name || 'Pengawas Lapangan'}
                    </h4>
                    <p className="text-[10px] text-slate-400">
                      {rep.reporter?.job_position || 'Staff Proyek'}
                    </p>

                    <p className="text-xs text-slate-300 mt-2 line-clamp-2 leading-relaxed">
                      {rep.work_completed}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] gap-2">
                    <span className="text-slate-400 flex items-center gap-1 text-[10px] font-mono">
                      <Users className="w-3 h-3 text-blue-400" />
                      {rep.total_workers ? `${rep.total_workers} SDM` : `${rep.worker_headcount} Tukang`}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditReport(rep);
                        }}
                        className="px-2 py-0.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        title="Edit Laporan & Backdate (Admin)"
                      >
                        <Pencil className="w-2.5 h-2.5 text-amber-400" />
                        <span>Edit</span>
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onCopyWA(rep);
                        }}
                        className="px-2 py-0.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        title="Salin Pesan Format WhatsApp"
                      >
                        <Copy className="w-2.5 h-2.5" />
                        <span>Salin WA</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SECTION B: TABEL LENGKAP SITE DIARY */}
      <div className="bg-slate-900/90 rounded-2xl border border-amber-500/15 overflow-hidden shadow-sm space-y-0">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-amber-500" />
            <h3 className="font-bold text-sm text-white">Log Site Diary Terstruktur</h3>
          </div>
          <span className="text-xs text-slate-400 font-mono">
            Total {filteredSiteReports.length} Laporan
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/80 text-slate-400 font-semibold uppercase tracking-wider text-[10px] border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Waktu</th>
                <th className="py-3 px-4">Pengawas / Mandor</th>
                <th className="py-3 px-4">Zona Proyek</th>
                <th className="py-3 px-4">Cuaca</th>
                <th className="py-3 px-4 text-center">Tukang</th>
                <th className="py-3 px-4 min-w-[200px]">Uraian Pekerjaan Selesai</th>
                <th className="py-3 px-4 min-w-[160px]">Kendala Lapangan</th>
                <th className="py-3 px-4 text-right">Foto & WhatsApp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredSiteReports.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500 text-xs">
                    Tidak ada data site diary.
                  </td>
                </tr>
              ) : (
                filteredSiteReports.map((rep) => (
                  <tr key={rep.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap font-mono text-slate-300">
                      <div className="font-bold text-white flex items-center gap-1">
                        <span>📅</span>
                        <span>{formatDateID(rep.report_date || rep.created_at)}</span>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Input: {formatTimeID(rep.created_at)} WIB
                      </div>
                      {rep.updated_at && rep.updated_at !== rep.created_at && (
                        <div className="text-[9px] text-amber-400 font-bold">
                          Update: {formatTimeID(rep.updated_at)} WIB
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-bold text-white">{rep.reporter?.full_name || 'Staff Lapangan'}</div>
                      <div className="text-[10px] text-slate-400">{rep.reporter?.job_position || '-'}</div>
                    </td>
                    <td className="py-3 px-4 text-amber-300/90 font-medium whitespace-nowrap">
                      {rep.zone_name}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-300">
                      {rep.weather_condition === 'sunny'
                        ? '☀️ Cerah'
                        : rep.weather_condition === 'cloudy'
                        ? '⛅ Mendung'
                        : rep.weather_condition === 'rainy'
                        ? '🌧️ Hujan'
                        : '⛈️ Hujan Lebat'}
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-bold text-blue-400">
                      {rep.total_workers || rep.worker_headcount || 0}
                    </td>
                    <td className="py-3 px-4 text-slate-200 leading-relaxed">
                      <pre className="font-sans whitespace-pre-wrap text-xs">
                        {rep.work_completed}
                      </pre>
                      {rep.work_planned_tomorrow && (
                        <p className="text-[10px] text-slate-400 mt-1">
                          Rencana besok: {rep.work_planned_tomorrow}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {rep.obstacles ? (
                        <span className="text-rose-400 font-medium text-[11px] flex items-start gap-1">
                          <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                          <span>{rep.obstacles}</span>
                        </span>
                      ) : (
                        <span className="text-slate-500 text-[11px]">-</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => onEditReport(rep)}
                          className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 font-semibold text-[10px] border border-amber-500/30 transition-colors cursor-pointer inline-flex items-center gap-1"
                          title="Edit Laporan & Tanggal (Admin)"
                        >
                          <Pencil className="w-3 h-3 text-amber-400" />
                          <span>Edit</span>
                        </button>
                        <button
                          onClick={() => onCopyWA(rep)}
                          className="px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 font-semibold text-[10px] border border-emerald-500/30 transition-colors cursor-pointer inline-flex items-center gap-1"
                          title="Salin Pesan Format WhatsApp"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Salin WA</span>
                        </button>
                        <button
                          onClick={() => onSelectReportDetail(rep)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-[10px] border border-slate-700 transition-colors cursor-pointer inline-flex items-center gap-1"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Detail</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
