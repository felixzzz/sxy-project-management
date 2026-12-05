'use client';

import React from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  FileBarChart,
  CalendarRange,
  Search,
  Download,
} from 'lucide-react';
import { AttendanceRecord } from '@/types/attendance';
import { formatDateID, formatTimeID, getAttendanceStatusLabel, isPunctualStatus } from '@/lib/utils';
import { SelectedPhotoData } from '../modals/PhotoLightboxModal';

interface AdminAttendanceTabProps {
  filteredRecords: AttendanceRecord[];
  searchQuery: string;
  setSearchQuery: (val: string) => void;
  dateFilter: 'all' | 'today' | '7days';
  setDateFilter: (val: 'all' | 'today' | '7days') => void;
  statusFilter: 'all' | 'present' | 'late';
  setStatusFilter: (val: 'all' | 'present' | 'late') => void;
  handleExportCSV: () => void;
  setSelectedPhoto: (photo: SelectedPhotoData | string | null) => void;
  setActiveTab: (tab: 'overview' | 'attendance' | 'site_reports' | 'reports' | 'staff' | 'site' | 'workhours' | 'security' | 'announcements') => void;
}

export function AdminAttendanceTab({
  filteredRecords,
  searchQuery,
  setSearchQuery,
  dateFilter,
  setDateFilter,
  statusFilter,
  setStatusFilter,
  handleExportCSV,
  setSelectedPhoto,
  setActiveTab,
}: AdminAttendanceTabProps) {
  const router = useRouter();

  return (
    <div className="space-y-4">
      {/* Shortcut Banner to Advanced Reports */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-slate-900 border border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
            <FileBarChart className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
              <span>Pusat Laporan & Rekapitulasi Presensi</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold border border-emerald-500/30">Lengkap</span>
            </h4>
            <p className="text-[11px] text-slate-400">
              Tersedia rekapitulasi harian terperinci, rekap bulanan tim, serta kartu riwayat absensi per personil staff.
            </p>
          </div>
        </div>
        <button
          onClick={() => {
            setActiveTab('reports');
            router.push('/admin?tab=reports');
          }}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 shrink-0 shadow-sm transition-all cursor-pointer active:scale-95"
        >
          <CalendarRange className="w-3.5 h-3.5" />
          <span>Buka Menu Rekapitulasi ➔</span>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-slate-900/90 p-4 rounded-2xl border border-amber-500/15 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari nama staff, jabatan, atau catatan..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full text-xs pl-10 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Filter Periode */}
          <div className="flex rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs">
            <button
              onClick={() => setDateFilter('all')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                dateFilter === 'all' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
              }`}
            >
              Semua
            </button>
            <button
              onClick={() => setDateFilter('today')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                dateFilter === 'today' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
              }`}
            >
              Hari Ini
            </button>
            <button
              onClick={() => setDateFilter('7days')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                dateFilter === '7days' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
              }`}
            >
              7 Hari
            </button>
          </div>

          {/* Filter Status */}
          <div className="flex rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                statusFilter === 'all' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
              }`}
            >
              Semua Status
            </button>
            <button
              onClick={() => setStatusFilter('present')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                statusFilter === 'present' ? 'bg-emerald-600 text-white' : 'text-slate-400'
              }`}
            >
              Tepat Waktu
            </button>
            <button
              onClick={() => setStatusFilter('late')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                statusFilter === 'late' ? 'bg-amber-600 text-white' : 'text-slate-400'
              }`}
            >
              Terlambat
            </button>
          </div>
        </div>
      </div>

      {/* Table Data */}
      <div className="bg-slate-900/90 rounded-2xl border border-amber-500/15 overflow-hidden shadow-sm">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h3 className="font-bold text-sm text-white">
              Data Log Kehadiran Lapangan ({filteredRecords.length})
            </h3>
            <p className="text-xs text-slate-400">Sinkronisasi otomatis dengan server Supabase</p>
          </div>
          <button
            onClick={handleExportCSV}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500/20 to-amber-500/10 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-extrabold flex items-center gap-2 cursor-pointer shadow-xs active:scale-95 transition-all"
            title="Export data absensi terfilter ke file CSV"
          >
            <Download className="w-4 h-4 text-amber-400" />
            <span>Export CSV ({filteredRecords.length} Log)</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950 text-slate-400 font-semibold border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Foto (IN / OUT)</th>
                <th className="py-3 px-4">Nama Staff</th>
                <th className="py-3 px-4">Jabatan</th>
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Jam Masuk</th>
                <th className="py-3 px-4">Jam Pulang</th>
                <th className="py-3 px-4">Deviasi GPS</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400 text-xs">
                    Tidak ada data absensi yang sesuai filter.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() =>
                            setSelectedPhoto({
                              url: item.check_in_photo_url,
                              title: 'Foto Selfie Masuk (Clock In)',
                              staffName: item.user?.full_name,
                              time: `${formatTimeID(item.check_in_time)} WIB`,
                              subtitle: `Tanggal: ${formatDateID(item.check_in_time)} • Deviasi GPS: ${Math.round(
                                item.check_in_distance_meters
                              )}m`,
                            })
                          }
                          className="w-9 h-12 rounded-lg overflow-hidden border border-emerald-500/40 relative group shrink-0 cursor-pointer shadow-xs"
                          title="Klik zoom Foto Masuk (Clock In)"
                        >
                          {item.check_in_photo_url.startsWith('data:') ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.check_in_photo_url}
                              alt="Masuk"
                              className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                            />
                          ) : (
                            <Image
                              src={item.check_in_photo_url}
                              alt="Masuk"
                              fill
                              unoptimized
                              className="object-cover group-hover:scale-110 transition-transform"
                            />
                          )}
                          <span className="absolute bottom-0 inset-x-0 bg-emerald-950/90 text-[7px] text-emerald-300 font-black text-center py-0.5 tracking-tighter">
                            IN
                          </span>
                        </button>

                        {item.check_out_photo_url ? (
                          <button
                            onClick={() =>
                              setSelectedPhoto({
                                url: item.check_out_photo_url!,
                                title: 'Foto Selfie Pulang (Clock Out)',
                                staffName: item.user?.full_name,
                                time: item.check_out_time
                                  ? `${formatTimeID(item.check_out_time)} WIB`
                                  : undefined,
                                subtitle: `Tanggal: ${
                                  item.check_out_time ? formatDateID(item.check_out_time) : '-'
                                } • Deviasi GPS: ${
                                  item.check_out_distance_meters
                                    ? Math.round(item.check_out_distance_meters)
                                    : 0
                                }m`,
                              })
                            }
                            className="w-9 h-12 rounded-lg overflow-hidden border border-amber-500/40 relative group shrink-0 cursor-pointer shadow-xs"
                            title="Klik zoom Foto Pulang (Clock Out)"
                          >
                            {item.check_out_photo_url.startsWith('data:') ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.check_out_photo_url}
                                alt="Pulang"
                                className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                              />
                            ) : (
                              <Image
                                src={item.check_out_photo_url}
                                alt="Pulang"
                                fill
                                unoptimized
                                className="object-cover group-hover:scale-110 transition-transform"
                              />
                            )}
                            <span className="absolute bottom-0 inset-x-0 bg-amber-950/90 text-[7px] text-amber-300 font-black text-center py-0.5 tracking-tighter">
                              OUT
                            </span>
                          </button>
                        ) : (
                          <div
                            className="w-9 h-12 rounded-lg border border-dashed border-slate-700/70 flex flex-col items-center justify-center text-[8px] text-slate-500 shrink-0 bg-slate-950/40"
                            title="Belum Melakukan Clock Out"
                          >
                            <span className="font-bold text-slate-400">OUT</span>
                            <span className="text-[7px] text-slate-500">-</span>
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-bold text-white whitespace-nowrap">
                      {item.user?.full_name}
                    </td>
                    <td className="py-3 px-4 text-slate-400 whitespace-nowrap">
                      {item.user?.job_position}
                    </td>
                    <td className="py-3 px-4 text-slate-300 font-mono whitespace-nowrap">
                      {formatDateID(item.check_in_time)}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-emerald-400 whitespace-nowrap">
                      {formatTimeID(item.check_in_time)} WIB
                    </td>
                    <td className="py-3 px-4 font-mono font-medium text-amber-400 whitespace-nowrap">
                      {item.check_out_time ? `${formatTimeID(item.check_out_time)} WIB` : '-'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-mono text-slate-300 bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                        ±{Math.round(item.check_in_distance_meters)}m
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isPunctualStatus(item.status)
                          ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                          : 'bg-amber-950 text-amber-400 border border-amber-800'
                      }`}>
                        {getAttendanceStatusLabel(item.status)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-400 max-w-[160px] truncate">
                      {item.notes || '-'}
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
