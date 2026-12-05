'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { AppHeader } from '@/components/navigation/AppHeader';
import { BottomNav } from '@/components/navigation/BottomNav';
import { AttendanceRecord } from '@/types/attendance';
import {
  formatTimeID,
  formatDateID,
  getAttendanceStatusLabel,
  getWIBParts,
  isPunctualStatus,
} from '@/lib/utils';
import { Calendar, MapPin, CheckCircle2, AlertCircle, X, Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase/client';

export default function RiwayatPage() {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();
  const [attendances, setAttendances] = useState<AttendanceRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [periodFilter, setPeriodFilter] = useState<'month' | 'all'>('month');
  const [currentWibYearMonth, setCurrentWibYearMonth] = useState<{
    year: number;
    monthIndex: number;
  } | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<{
    url: string;
    title: string;
    subtitle?: string;
    time?: string;
  } | string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      const wib = getWIBParts(new Date());
      setCurrentWibYearMonth({ year: wib.year, monthIndex: wib.monthIndex });
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!isAuthLoading && !user) {
      router.push('/login');
    }
  }, [user, isAuthLoading, router]);

  useEffect(() => {
    async function loadAttendances() {
      if (!user) return;
      setIsLoading(true);
      const supabase = createClient();
      if (!supabase) {
        setIsLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from('attendances')
        .select('*')
        .eq('user_id', user.id)
        .order('check_in_time', { ascending: false })
        .limit(200);

      if (!error && data) {
        setAttendances(data);
      }
      setIsLoading(false);
    }

    loadAttendances();
  }, [user]);

  const filteredAttendances = useMemo(() => {
    if (periodFilter === 'all' || !currentWibYearMonth) {
      return attendances;
    }
    return attendances.filter((item) => {
      const wib = getWIBParts(item.check_in_time);
      return (
        wib.year === currentWibYearMonth.year &&
        wib.monthIndex === currentWibYearMonth.monthIndex
      );
    });
  }, [attendances, periodFilter, currentWibYearMonth]);

  const summary = useMemo(() => {
    const total = filteredAttendances.length;
    const onTime = filteredAttendances.filter((a) => isPunctualStatus(a.status)).length;
    const late = filteredAttendances.filter((a) => a.status === 'late').length;
    return { total, onTime, late };
  }, [filteredAttendances]);

  if (isAuthLoading || !user) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
        <p className="text-xs text-slate-400">Memeriksa autentikasi...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-24">
      <AppHeader user={user} />

      <main className="max-w-md mx-auto px-4 pt-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              Yayasan Guang Ji Indonesia
            </span>
            <h2 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
              Riwayat Kehadiran
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Catatan absensi {user.full_name}
            </p>
          </div>

          {/* Toggle Filter Periode: Bulan Ini vs Semua */}
          <div className="p-1 bg-white dark:bg-slate-900 rounded-xl border border-amber-500/20 flex items-center text-[11px] font-bold shadow-xs shrink-0">
            <button
              type="button"
              onClick={() => setPeriodFilter('month')}
              className={`px-2.5 py-1 rounded-lg flex items-center gap-1 transition-all cursor-pointer ${
                periodFilter === 'month'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Calendar className="w-3 h-3" />
              <span>Bulan Ini</span>
            </button>
            <button
              type="button"
              onClick={() => setPeriodFilter('all')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                periodFilter === 'all'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Semua
            </button>
          </div>
        </div>

        {/* Ringkasan Cepat */}
        {!isLoading && filteredAttendances.length > 0 && (
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              <div className="font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                {summary.total}
              </div>
              <div className="text-[10px] text-slate-500">Total Hari</div>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50">
              <div className="font-mono text-sm font-extrabold text-emerald-700 dark:text-emerald-400">
                {summary.onTime}
              </div>
              <div className="text-[10px] text-emerald-700 dark:text-emerald-400">Tepat Waktu</div>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50">
              <div className="font-mono text-sm font-extrabold text-amber-700 dark:text-amber-400">
                {summary.late}
              </div>
              <div className="text-[10px] text-amber-700 dark:text-amber-400">Terlambat</div>
            </div>
          </div>
        )}

        {/* List Riwayat Kartu */}
        {isLoading ? (
          <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
            <span className="text-xs">Memuat riwayat absensi...</span>
          </div>
        ) : filteredAttendances.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 border border-amber-500/15 dark:border-amber-500/10 text-center">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {periodFilter === 'month'
                ? 'Belum ada riwayat absensi bulan ini'
                : 'Belum ada riwayat absensi'}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Catatan kehadiran Anda akan otomatis muncul di sini setelah melakukan absensi masuk.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredAttendances.map((item) => {
              const punctual = isPunctualStatus(item.status);
              const statusLabel = getAttendanceStatusLabel(item.status);

              return (
                <div
                  key={item.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-amber-500/15 dark:border-amber-500/10 shadow-sm"
                >
                  <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs ${
                          punctual
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                            : 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {punctual ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : (
                          <AlertCircle className="w-4 h-4" />
                        )}
                      </div>
                      <div>
                        <h4 className="font-semibold text-xs text-slate-900 dark:text-white">
                          {formatDateID(item.check_in_time)}
                        </h4>
                        <span
                          className={`text-[10px] font-semibold uppercase ${
                            punctual
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </div>
                    </div>

                    {/* Thumbnail Foto Selfie Masuk & Pulang */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.check_in_photo_url ? (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedPhoto({
                              url: item.check_in_photo_url,
                              title: 'Foto Selfie Masuk (Clock In)',
                              time: `${formatTimeID(item.check_in_time)} WIB`,
                              subtitle: `${statusLabel} • Jarak: ${Math.round(
                                item.check_in_distance_meters
                              )}m`,
                            })
                          }
                          className="relative group rounded-lg overflow-hidden border border-emerald-500/40 w-11 h-14 shrink-0 cursor-pointer shadow-xs"
                          title="Lihat Foto Masuk (Clock In)"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.check_in_photo_url}
                            alt="Foto Absen Masuk"
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                          <div className="absolute inset-0 bg-black/25 group-hover:bg-transparent flex items-end justify-center p-0.5">
                            <span className="text-[7px] text-emerald-300 bg-emerald-950/90 px-1 py-0.2 rounded font-extrabold">
                              IN
                            </span>
                          </div>
                        </button>
                      ) : null}

                      {item.check_out_photo_url ? (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedPhoto({
                              url: item.check_out_photo_url!,
                              title: 'Foto Selfie Pulang (Clock Out)',
                              time: item.check_out_time
                                ? `${formatTimeID(item.check_out_time)} WIB`
                                : undefined,
                              subtitle: `Presensi Pulang • Jarak: ${
                                item.check_out_distance_meters
                                  ? Math.round(item.check_out_distance_meters)
                                  : 0
                              }m`,
                            })
                          }
                          className="relative group rounded-lg overflow-hidden border border-amber-500/40 w-11 h-14 shrink-0 cursor-pointer shadow-xs"
                          title="Lihat Foto Pulang (Clock Out)"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.check_out_photo_url}
                            alt="Foto Absen Pulang"
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                          <div className="absolute inset-0 bg-black/25 group-hover:bg-transparent flex items-end justify-center p-0.5">
                            <span className="text-[7px] text-amber-300 bg-amber-950/90 px-1 py-0.2 rounded font-extrabold">
                              OUT
                            </span>
                          </div>
                        </button>
                      ) : (
                        <div
                          className="w-11 h-14 rounded-lg border border-dashed border-slate-300 dark:border-slate-700/80 flex flex-col items-center justify-center text-[7px] text-slate-400 shrink-0 bg-slate-50 dark:bg-slate-800/40"
                          title="Belum Absen Pulang (Clock Out)"
                        >
                          <span className="font-bold text-slate-500 dark:text-slate-400">OUT</span>
                          <span className="text-[7px] text-slate-400">
                            {item.check_out_time ? 'Selesai' : 'Belum'}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Detail Waktu & Jarak */}
                  <div className="grid grid-cols-2 gap-2 text-xs mb-2">
                    <div className="p-2 bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200/50 dark:border-emerald-800/40 rounded-xl">
                      <span className="text-[10px] text-emerald-700 dark:text-emerald-400 block mb-0.5 font-medium">
                        Jam Masuk
                      </span>
                      <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                        {formatTimeID(item.check_in_time)} WIB
                      </span>
                    </div>
                    <div className="p-2 bg-amber-50/40 dark:bg-amber-950/20 border border-amber-200/50 dark:border-amber-800/40 rounded-xl">
                      <span className="text-[10px] text-amber-700 dark:text-amber-400 block mb-0.5 font-medium">
                        Jam Pulang
                      </span>
                      <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                        {item.check_out_time
                          ? `${formatTimeID(item.check_out_time)} WIB`
                          : 'Belum Pulang'}
                      </span>
                    </div>
                  </div>

                  {/* Metadata GPS */}
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                    <div className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>Jarak saat absen:</span>
                      <strong className="text-slate-700 dark:text-slate-300 font-mono">
                        {Math.round(item.check_in_distance_meters)}m
                      </strong>
                    </div>
                    {item.notes && (
                      <span className="truncate max-w-[140px] text-[10px] text-slate-400 italic">
                        &quot;{item.notes}&quot;
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Modal Zoom Foto */}
      {selectedPhoto && (
        <div className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4">
          <button
            onClick={() => setSelectedPhoto(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-slate-800 text-white hover:bg-slate-700 cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
          <div className="max-w-sm w-full bg-slate-900 rounded-2xl overflow-hidden shadow-2xl border border-amber-500/30">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={typeof selectedPhoto === 'string' ? selectedPhoto : selectedPhoto.url}
              alt="Foto Absensi Lengkap"
              className="w-full max-h-[70vh] object-contain bg-black"
            />
            <div className="p-4 bg-slate-900 text-white text-xs space-y-1">
              <p className="font-semibold text-amber-400">
                {typeof selectedPhoto === 'object' && selectedPhoto.title
                  ? selectedPhoto.title
                  : 'Bukti Foto Absensi Lapangan • Yayasan Guang Ji'}
              </p>
              {typeof selectedPhoto === 'object' && selectedPhoto.time && (
                <p className="text-white font-mono font-bold text-xs">{selectedPhoto.time}</p>
              )}
              <p className="text-slate-400 text-[11px]">
                {typeof selectedPhoto === 'object' && selectedPhoto.subtitle
                  ? selectedPhoto.subtitle
                  : 'Foto terverifikasi dengan koordinat GPS dan cap waktu satelit.'}
              </p>
            </div>
          </div>
        </div>
      )}

      <BottomNav userRole={user.role} />
    </div>
  );
}
