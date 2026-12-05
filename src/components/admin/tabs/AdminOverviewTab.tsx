'use client';

import React from 'react';
import Image from 'next/image';
import {
  Users,
  CheckCircle2,
  MapPin,
  Clock,
  Radio,
  ExternalLink,
  FileText,
  ChevronRight,
  Sliders,
  Megaphone,
  Phone,
} from 'lucide-react';
import { AttendanceRecord, DailySiteReport, ProjectSite } from '@/types/attendance';
import { formatTimeID, getAttendanceStatusLabel, isPunctualStatus } from '@/lib/utils';
import { DynamicSiteMap } from '@/components/map/DynamicSiteMap';
import { SelectedPhotoData } from '../modals/PhotoLightboxModal';

export interface AdminMetrics {
  total: number;
  activeStaff: number;
  presentToday: number;
  lateToday: number;
  attendanceRate: number;
  avgDist: number;
}

export interface SiteFormState {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radius_meters: number;
  work_start_time: string;
  work_end_time: string;
  late_tolerance_minutes: number;
  work_days: string[];
  require_selfie: boolean;
  max_gps_accuracy: number;
  allow_overtime: boolean;
  emergency_contact: string;
  announcement: string;
}

interface AdminOverviewTabProps {
  metrics: AdminMetrics;
  siteForm: SiteFormState;
  site: ProjectSite;
  attendances: AttendanceRecord[];
  reportsToday: DailySiteReport[];
  totalHeadcountToday: number;
  latestWeatherCondition: string;
  setActiveTab: (tab: 'overview' | 'attendance' | 'site_reports' | 'reports' | 'staff' | 'site' | 'workhours' | 'security' | 'announcements') => void;
  setSelectedPhoto: (photo: SelectedPhotoData | string | null) => void;
}

export function AdminOverviewTab({
  metrics,
  siteForm,
  site,
  attendances,
  reportsToday,
  totalHeadcountToday,
  latestWeatherCondition,
  setActiveTab,
  setSelectedPhoto,
}: AdminOverviewTabProps) {
  return (
    <div className="space-y-6">
      {/* 4 Stat Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 lg:gap-4">
        {/* 1. Total Staff */}
        <div className="p-4 lg:p-5 rounded-2xl bg-slate-900/90 border border-amber-500/20 shadow-xs relative overflow-hidden group">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Total Tim Proyek</span>
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="font-mono text-3xl font-extrabold text-white tracking-tight tabular-nums">
            {metrics.total}
          </div>
          <p className="text-[11px] text-amber-400/90 mt-1 font-medium">
            {metrics.activeStaff} staf aktif terdaftar
          </p>
        </div>

        {/* 2. Kehadiran Hari Ini */}
        <div className="p-4 lg:p-5 rounded-2xl bg-slate-900/90 border border-emerald-500/20 shadow-xs relative overflow-hidden group">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Kehadiran Hari Ini</span>
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-3xl font-extrabold text-emerald-400 tracking-tight tabular-nums">
              {metrics.presentToday}
            </span>
            <span className="text-xs font-mono text-slate-400">/ {metrics.total} staf</span>
          </div>
          <div className="w-full bg-slate-800 rounded-full h-1.5 mt-2 overflow-hidden">
            <div
              className="bg-gradient-to-r from-emerald-500 to-amber-500 h-1.5 rounded-full transition-all duration-500"
              style={{ width: `${metrics.attendanceRate}%` }}
            />
          </div>
        </div>

        {/* 3. Kepatuhan Geofence */}
        <div className="p-4 lg:p-5 rounded-2xl bg-slate-900/90 border border-amber-500/20 shadow-xs relative overflow-hidden group">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Kepatuhan Geofence</span>
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <MapPin className="w-4 h-4" />
            </div>
          </div>
          <div className="font-mono text-3xl font-extrabold text-white tracking-tight tabular-nums">
            100%
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Deviasi rata-rata: <strong className="text-amber-400 font-mono">±{metrics.avgDist}m</strong>
          </p>
        </div>

        {/* 4. Jadwal Operasional */}
        <div className="p-4 lg:p-5 rounded-2xl bg-slate-900/90 border border-amber-500/20 shadow-xs relative overflow-hidden group">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Jam Operasional</span>
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="font-mono text-2xl font-extrabold text-white tracking-tight tabular-nums">
            {siteForm.work_start_time} - {siteForm.work_end_time}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Toleransi: <strong className="text-amber-400 font-mono">+{siteForm.late_tolerance_minutes} mnt</strong>
          </p>
        </div>
      </div>

      {/* Two Column Layout on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left (7 cols): Live Attendance Stream Feed */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-slate-900/90 rounded-2xl border border-amber-500/15 overflow-hidden shadow-sm">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
                <h3 className="font-bold text-sm text-white">
                  Aktivitas Presensi Terkini
                </h3>
              </div>
              <button
                onClick={() => setActiveTab('attendance')}
                className="text-xs text-amber-400 hover:text-amber-300 font-semibold flex items-center gap-1 cursor-pointer"
              >
                <span>Lihat Semua Log</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>

            <div className="divide-y divide-slate-800/80">
              {attendances.slice(0, 5).map((item) => (
                <div key={item.id} className="p-4 hover:bg-slate-800/40 transition-colors flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {/* Photo Thumbnails (Masuk & Pulang) */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() =>
                          setSelectedPhoto({
                            url: item.check_in_photo_url,
                            title: 'Foto Selfie Masuk (Clock In)',
                            staffName: item.user?.full_name,
                            time: `${formatTimeID(item.check_in_time)} WIB`,
                            subtitle: `Presensi Masuk • Jarak: ${Math.round(
                              item.check_in_distance_meters
                            )}m`,
                          })
                        }
                        className="relative w-10 h-13 rounded-xl overflow-hidden border border-emerald-500/40 shrink-0 group cursor-pointer shadow-xs"
                        title="Foto Masuk (Clock In)"
                      >
                        {item.check_in_photo_url.startsWith('data:') ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.check_in_photo_url}
                            alt="Selfie Masuk"
                            className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                          />
                        ) : (
                          <Image
                            src={item.check_in_photo_url}
                            alt="Selfie Masuk"
                            fill
                            unoptimized
                            className="object-cover group-hover:scale-110 transition-transform"
                          />
                        )}
                        <div className="absolute inset-0 bg-black/25 group-hover:bg-transparent flex items-end justify-center p-0.5">
                          <span className="text-[7px] text-emerald-300 bg-emerald-950/90 px-1 py-0.2 rounded font-extrabold">
                            IN
                          </span>
                        </div>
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
                              subtitle: `Presensi Pulang • Jarak: ${
                                item.check_out_distance_meters
                                  ? Math.round(item.check_out_distance_meters)
                                  : 0
                              }m`,
                            })
                          }
                          className="relative w-10 h-13 rounded-xl overflow-hidden border border-amber-500/40 shrink-0 group cursor-pointer shadow-xs"
                          title="Foto Pulang (Clock Out)"
                        >
                          {item.check_out_photo_url.startsWith('data:') ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.check_out_photo_url}
                              alt="Selfie Pulang"
                              className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                            />
                          ) : (
                            <Image
                              src={item.check_out_photo_url}
                              alt="Selfie Pulang"
                              fill
                              unoptimized
                              className="object-cover group-hover:scale-110 transition-transform"
                            />
                          )}
                          <div className="absolute inset-0 bg-black/25 group-hover:bg-transparent flex items-end justify-center p-0.5">
                            <span className="text-[7px] text-amber-300 bg-amber-950/90 px-1 py-0.2 rounded font-extrabold">
                              OUT
                            </span>
                          </div>
                        </button>
                      ) : (
                        <div
                          className="w-10 h-13 rounded-xl border border-dashed border-slate-700/80 flex flex-col items-center justify-center text-[7px] text-slate-500 shrink-0 bg-slate-950/40"
                          title="Belum Absen Pulang (Clock Out)"
                        >
                          <span className="font-bold text-slate-400">OUT</span>
                          <span className="text-[7px] text-slate-500">Belum</span>
                        </div>
                      )}
                    </div>

                    <div className="min-w-0">
                      <h4 className="text-xs font-bold text-white truncate">
                        {item.user?.full_name}
                      </h4>
                      <p className="text-[11px] text-slate-400 truncate">
                        {item.user?.job_position}
                      </p>
                      <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-400">
                        <span className="flex items-center gap-1 text-amber-400/90 font-mono">
                          <Clock className="w-3 h-3" /> {formatTimeID(item.check_in_time)} WIB
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1 text-emerald-400/90 font-mono">
                          <MapPin className="w-3 h-3" /> {Math.round(item.check_in_distance_meters)}m
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                      isPunctualStatus(item.status)
                        ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800/60'
                        : 'bg-amber-950/80 text-amber-400 border border-amber-800/60'
                    }`}>
                      {getAttendanceStatusLabel(item.status)}
                    </span>
                    {item.notes && (
                      <p className="text-[10px] text-slate-400 max-w-[120px] truncate mt-1 italic">
                        &quot;{item.notes}&quot;
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right (5 cols): Mini Map & Active Announcements */}
        <div className="lg:col-span-5 space-y-4">
          {/* Site Diary Preview Banner */}
          <div className="bg-gradient-to-r from-amber-500/15 via-blue-500/10 to-slate-900/90 p-4 rounded-2xl border border-amber-500/25 flex items-center justify-between gap-3 shadow-xs">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-400 uppercase tracking-wider">
                <FileText className="w-3.5 h-3.5" />
                <span>Site Diary & Dokumentasi Proyek</span>
              </div>
              <p className="text-xs font-semibold text-white mt-1">
                {reportsToday.length} laporan progres hari ini • {totalHeadcountToday} tukang di lapangan
              </p>
              <p className="text-[10px] text-slate-400 mt-0.5">
                Cuaca: {latestWeatherCondition === 'sunny' ? 'Cerah ☀️' : latestWeatherCondition === 'cloudy' ? 'Berawan ⛅' : latestWeatherCondition === 'rainy' ? 'Hujan 🌧️' : 'Hujan Lebat ⛈️'}
              </p>
            </div>
            <button
              onClick={() => setActiveTab('site_reports')}
              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-xl transition-all flex items-center gap-1 shrink-0 cursor-pointer shadow-sm"
            >
              <span>Buka Log</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Interactive Site Radar */}
          <div className="bg-slate-900/90 rounded-2xl border border-amber-500/15 p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-amber-500" />
                <h3 className="font-bold text-xs text-white">Radar & Geofence Site Proyek</h3>
              </div>
              <span className="text-[10px] font-mono text-emerald-400 font-bold bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-800/50">
                Radius {site.radius_meters}m
              </span>
            </div>

            <div className="h-44 rounded-xl overflow-hidden border border-slate-800">
              <DynamicSiteMap
                siteLat={site.latitude}
                siteLng={site.longitude}
                siteName={site.name}
                radiusMeters={site.radius_meters}
                userLat={null}
                userLng={null}
                isWithinRadius={true}
              />
            </div>

            <div className="text-[11px] text-slate-400 space-y-1">
              <p className="font-semibold text-slate-200">{site.name}</p>
              <p className="truncate text-slate-400">{site.address}</p>
            </div>

            <button
              onClick={() => setActiveTab('site')}
              className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-amber-400 font-semibold rounded-xl text-xs flex items-center justify-center gap-1.5 border border-slate-700 transition-colors cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Ubah Koordinat & Radius</span>
            </button>
          </div>

          {/* Active Announcement Card */}
          <div className="bg-slate-900/90 rounded-2xl border border-amber-500/15 p-4 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-amber-400" />
                <h4 className="font-bold text-xs text-white">Pengumuman Aktif di Layar Staf</h4>
              </div>
              <button
                onClick={() => setActiveTab('announcements')}
                className="text-[10px] text-amber-400 hover:underline font-semibold"
              >
                Edit
              </button>
            </div>
            <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-xs text-amber-200/90 leading-relaxed">
              {siteForm.announcement || 'Belum ada pengumuman aktif'}
            </div>
            <div className="text-[10px] text-slate-400 flex items-center gap-1.5 pt-1">
              <Phone className="w-3 h-3 text-emerald-400" />
              <span>Kontak Darurat: <strong className="text-slate-300 font-mono">{siteForm.emergency_contact}</strong></span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
