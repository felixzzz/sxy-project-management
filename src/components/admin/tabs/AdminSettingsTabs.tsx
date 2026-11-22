'use client';

import React from 'react';
import {
  Sliders,
  Loader2,
  Save,
  Clock,
  ShieldCheck,
  Sparkles,
  Megaphone,
} from 'lucide-react';
import { DynamicSiteMap } from '@/components/map/DynamicSiteMap';

export interface SiteFormData {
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

interface SiteSettingsProps {
  siteForm: SiteFormData;
  setSiteForm: React.Dispatch<React.SetStateAction<SiteFormData>>;
  handleSaveSettings: (sectionName: string, payload: Partial<SiteFormData>) => Promise<void>;
  isSaving: boolean;
}

export function AdminSiteSettingsTab({
  siteForm,
  setSiteForm,
  handleSaveSettings,
  isSaving,
}: SiteSettingsProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 bg-slate-900/90 rounded-2xl border border-amber-500/15 p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div>
            <h3 className="font-bold text-sm text-white">Titik Koordinat & Radius Geofence</h3>
            <p className="text-xs text-slate-400">Tentukan titik pusat dan batas toleransi absensi ponsel</p>
          </div>
          <span className="font-mono font-bold text-xs text-amber-400 bg-amber-500/15 px-3 py-1 rounded-xl border border-amber-500/30">
            Radius: {siteForm.radius_meters}m
          </span>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Nama Proyek / Site
            </label>
            <input
              type="text"
              value={siteForm.name}
              onChange={(e) => setSiteForm({ ...siteForm, name: e.target.value })}
              className="w-full text-xs px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Alamat Lengkap
            </label>
            <input
              type="text"
              value={siteForm.address}
              onChange={(e) => setSiteForm({ ...siteForm, address: e.target.value })}
              className="w-full text-xs px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Latitude
              </label>
              <input
                type="number"
                step="0.0000001"
                value={siteForm.latitude}
                onChange={(e) => setSiteForm({ ...siteForm, latitude: parseFloat(e.target.value) || 0 })}
                className="w-full text-xs font-mono px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Longitude
              </label>
              <input
                type="number"
                step="0.0000001"
                value={siteForm.longitude}
                onChange={(e) => setSiteForm({ ...siteForm, longitude: parseFloat(e.target.value) || 0 })}
                className="w-full text-xs font-mono px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>
          </div>

          {/* Radius Slider */}
          <div className="pt-2">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-amber-500" />
                <span>Radius Toleransi Geofence</span>
              </span>
              <span className="font-mono font-bold text-sm text-emerald-400">
                {siteForm.radius_meters} Meter
              </span>
            </div>
            <input
              type="range"
              min="20"
              max="500"
              step="10"
              value={siteForm.radius_meters}
              onChange={(e) => setSiteForm({ ...siteForm, radius_meters: parseInt(e.target.value, 10) })}
              className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
            />
            <div className="flex justify-between text-[10px] text-slate-500 mt-1">
              <span>Ketat (20m)</span>
              <span>Rekomendasi (100m)</span>
              <span>Luas (500m)</span>
            </div>
          </div>

          <button
            onClick={() =>
              handleSaveSettings('Lokasi & Geofence', {
                name: siteForm.name,
                address: siteForm.address,
                latitude: siteForm.latitude,
                longitude: siteForm.longitude,
                radius_meters: siteForm.radius_meters,
              })
            }
            disabled={isSaving}
            className="w-full py-3 px-4 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4 stroke-[2.5]" />}
            <span>Simpan Konfigurasi Lokasi & Radius</span>
          </button>
        </div>
      </div>

      {/* Map Preview */}
      <div className="lg:col-span-5 bg-slate-900/90 rounded-2xl border border-amber-500/15 p-5 shadow-sm space-y-3">
        <h4 className="font-bold text-xs text-white">Live Map Preview</h4>
        <div className="h-96 rounded-xl overflow-hidden border border-slate-800">
          <DynamicSiteMap
            siteLat={siteForm.latitude}
            siteLng={siteForm.longitude}
            siteName={siteForm.name}
            radiusMeters={siteForm.radius_meters}
            userLat={null}
            userLng={null}
            isWithinRadius={true}
          />
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          Pin bergambar lambang Yayasan Guang Ji menandakan titik pusat proyek. Lingkaran putus-putus menunjukkan area di mana staf diperbolehkan melakukan absensi kehadiran.
        </p>
      </div>
    </div>
  );
}

export function AdminWorkHoursTab({
  siteForm,
  setSiteForm,
  handleSaveSettings,
  isSaving,
}: SiteSettingsProps) {
  return (
    <div className="max-w-2xl bg-slate-900/90 rounded-2xl border border-amber-500/15 p-6 shadow-sm space-y-5">
      <div className="pb-3 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <Clock className="w-5 h-5 text-amber-500" />
          <h3 className="font-bold text-sm text-white">Pengaturan Jam Kerja, Shift & Toleransi</h3>
        </div>
        <p className="text-xs text-slate-400 mt-0.5">
          Atur jam masuk, jam pulang, toleransi keterlambatan dan hari kerja operasional lapangan
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">
            Jam Masuk Resmi (WIB)
          </label>
          <input
            type="time"
            value={siteForm.work_start_time}
            onChange={(e) => setSiteForm({ ...siteForm, work_start_time: e.target.value })}
            className="w-full text-xs font-mono px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
          />
          <span className="text-[10px] text-slate-500 mt-1 block">Waktu check-in pagi standar</span>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">
            Jam Pulang Resmi (WIB)
          </label>
          <input
            type="time"
            value={siteForm.work_end_time}
            onChange={(e) => setSiteForm({ ...siteForm, work_end_time: e.target.value })}
            className="w-full text-xs font-mono px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
          />
          <span className="text-[10px] text-slate-500 mt-1 block">Waktu check-out sore standar</span>
        </div>
      </div>

      {/* Toleransi Keterlambatan */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs font-semibold text-slate-300">
            Batas Toleransi Keterlambatan
          </label>
          <span className="text-xs font-mono font-bold text-amber-400">
            +{siteForm.late_tolerance_minutes} Menit
          </span>
        </div>
        <input
          type="range"
          min="0"
          max="60"
          step="5"
          value={siteForm.late_tolerance_minutes}
          onChange={(e) => setSiteForm({ ...siteForm, late_tolerance_minutes: parseInt(e.target.value, 10) })}
          className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
        />
        <div className="flex justify-between text-[10px] text-slate-500 mt-1">
          <span>0 mnt (Ketat)</span>
          <span>15 mnt (Standar Proyek)</span>
          <span>60 mnt (Longgar)</span>
        </div>
        <p className="text-[11px] text-slate-400 mt-1.5">
          Staf yang absen masuk setelah pukul{' '}
          <strong className="text-amber-300 font-mono">
            {siteForm.work_start_time} + {siteForm.late_tolerance_minutes} menit
          </strong>{' '}
          akan otomatis ditandai berstatus &quot;Terlambat&quot;.
        </p>
      </div>

      {/* Hari Kerja Operasional */}
      <div>
        <label className="block text-xs font-semibold text-slate-300 mb-2">
          Hari Kerja Operasional
        </label>
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
          {['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'].map((day) => {
            const isChecked = siteForm.work_days.includes(day);
            return (
              <button
                type="button"
                key={day}
                onClick={() => {
                  const updated = isChecked
                    ? siteForm.work_days.filter((d) => d !== day)
                    : [...siteForm.work_days, day];
                  setSiteForm({ ...siteForm, work_days: updated });
                }}
                className={`py-2 px-1 rounded-xl text-xs font-semibold transition-all cursor-pointer text-center ${
                  isChecked
                    ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                    : 'bg-slate-950 text-slate-500 border border-slate-800'
                }`}
              >
                {day}
              </button>
            );
          })}
        </div>
      </div>

      {/* Kebijakan Lembur */}
      <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
        <div>
          <h4 className="text-xs font-bold text-white">Hitung Absensi Lembur (Overtime)</h4>
          <p className="text-[11px] text-slate-400">
            Otomatis catat status lembur jika staf check-out di atas jam pulang resmi
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSiteForm({ ...siteForm, allow_overtime: !siteForm.allow_overtime })}
          className={`w-12 h-6 rounded-full p-1 transition-colors cursor-pointer ${
            siteForm.allow_overtime ? 'bg-amber-500' : 'bg-slate-800'
          }`}
        >
          <div className={`w-4 h-4 rounded-full bg-slate-950 transition-transform ${
            siteForm.allow_overtime ? 'translate-x-6' : 'translate-x-0'
          }`} />
        </button>
      </div>

      <button
        onClick={() =>
          handleSaveSettings('Jam Kerja & Shift', {
            work_start_time: siteForm.work_start_time,
            work_end_time: siteForm.work_end_time,
            late_tolerance_minutes: siteForm.late_tolerance_minutes,
            work_days: siteForm.work_days,
            allow_overtime: siteForm.allow_overtime,
          })
        }
        disabled={isSaving}
        className="w-full py-3 px-4 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
      >
        {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4 stroke-[2.5]" />}
        <span>Simpan Pengaturan Jam Kerja</span>
      </button>
    </div>
  );
}

export function AdminSecurityTab({
  siteForm,
  setSiteForm,
  handleSaveSettings,
  isSaving,
}: SiteSettingsProps) {
  return (
    <div className="max-w-2xl bg-slate-900/90 rounded-2xl border border-amber-500/15 p-6 shadow-sm space-y-5">
      <div className="pb-3 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-400" />
          <h3 className="font-bold text-sm text-white">Kebijakan Keamanan, Kamera & Anti-Fraud</h3>
        </div>
        <p className="text-xs text-slate-400 mt-0.5">
          Validasi biometrik wajah realtime, batas akurasi satelit GPS dan perlindungan anti-spoofing
        </p>
      </div>

      {/* Wajib Foto Selfie */}
      <div className="flex items-center justify-between pb-4 border-b border-slate-800/80">
        <div>
          <h4 className="text-xs font-bold text-white">Wajib Kamera Langsung (Selfie Realtime)</h4>
          <p className="text-[11px] text-slate-400 max-w-md">
            Memaksa browser membuka kamera perangkat dan memblokir upload foto dari galeri untuk mencegah manipulasi absensi.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSiteForm({ ...siteForm, require_selfie: !siteForm.require_selfie })}
          className={`w-12 h-6 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
            siteForm.require_selfie ? 'bg-emerald-500' : 'bg-slate-800'
          }`}
        >
          <div className={`w-4 h-4 rounded-full bg-slate-950 transition-transform ${
            siteForm.require_selfie ? 'translate-x-6' : 'translate-x-0'
          }`} />
        </button>
      </div>

      {/* Batas Akurasi GPS */}
      <div className="space-y-2 pb-4 border-b border-slate-800/80">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-xs font-bold text-white">Batas Deviasi / Akurasi Sinyal GPS</h4>
            <p className="text-[11px] text-slate-400">
              Tolak absensi jika sinyal GPS ponsel terlalu kabur (akurasi buruk)
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-emerald-400">
            Maks ±{siteForm.max_gps_accuracy} Meter
          </span>
        </div>
        <input
          type="range"
          min="10"
          max="100"
          step="5"
          value={siteForm.max_gps_accuracy}
          onChange={(e) => setSiteForm({ ...siteForm, max_gps_accuracy: parseInt(e.target.value, 10) })}
          className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
        />
        <div className="flex justify-between text-[10px] text-slate-500">
          <span>±10m (Sangat Presisi)</span>
          <span>±50m (Standar HP)</span>
          <span>±100m (Toleransi Tinggi)</span>
        </div>
      </div>

      {/* Watermark Otomatis */}
      <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-400" />
          <h4 className="text-xs font-bold text-white">Watermark Koordinat & Cap Waktu Otomatis</h4>
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          Setiap foto selfie yang diambil akan langsung ditempeli stempel permanen berupa identitas{' '}
          <strong className="text-slate-200">Yayasan Guang Ji Indonesia</strong>, nama staf, titik koordinat satelit GPS, jarak dari lokasi site, dan tanggal/jam WIB.
        </p>
      </div>

      <button
        onClick={() =>
          handleSaveSettings('Keamanan & Validasi', {
            require_selfie: siteForm.require_selfie,
            max_gps_accuracy: siteForm.max_gps_accuracy,
          })
        }
        disabled={isSaving}
        className="w-full py-3 px-4 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
      >
        {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4 stroke-[2.5]" />}
        <span>Simpan Kebijakan Keamanan</span>
      </button>
    </div>
  );
}

export function AdminAnnouncementsTab({
  siteForm,
  setSiteForm,
  handleSaveSettings,
  isSaving,
}: SiteSettingsProps) {
  return (
    <div className="max-w-2xl bg-slate-900/90 rounded-2xl border border-amber-500/15 p-6 shadow-sm space-y-5">
      <div className="pb-3 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <Megaphone className="w-5 h-5 text-amber-500" />
          <h3 className="font-bold text-sm text-white">Pengumuman Proyek & Kontak Koordinator</h3>
        </div>
        <p className="text-xs text-slate-400 mt-0.5">
          Pesan yang Anda tulis di sini akan langsung tampil pada layar beranda seluruh staf lapangan
        </p>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-300 mb-1">
          Isi Pesan / Pengumuman Lapangan (Banner Berjalan)
        </label>
        <textarea
          rows={3}
          value={siteForm.announcement}
          onChange={(e) => setSiteForm({ ...siteForm, announcement: e.target.value })}
          placeholder="Contoh: Seluruh pekerja wajib mengenakan helm keselamatan dan rompi APD..."
          className="w-full text-xs px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-300 mb-1">
          Kontak Darurat / Koordinator Lapangan
        </label>
        <input
          type="text"
          value={siteForm.emergency_contact}
          onChange={(e) => setSiteForm({ ...siteForm, emergency_contact: e.target.value })}
          placeholder="Contoh: 0811-9876-5432 (Hendra Wijaya - Project Director)"
          className="w-full text-xs px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
        />
        <span className="text-[10px] text-slate-500 mt-1 block">Nomor telepon/WhatsApp koordinator yang dapat dihubungi saat kendala absensi</span>
      </div>

      {/* Pratinjau Tampilan */}
      <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
        <span className="text-[10px] uppercase font-bold text-slate-400">Pratinjau Tampilan di HP Staf:</span>
        <div className="px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500/10 via-emerald-500/10 to-transparent border border-amber-500/20 text-xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 block">
            Yayasan Guang Ji Indonesia
          </span>
          <p className="text-slate-200 font-semibold text-xs">Presensi Proyek Sekolah Guang Ming Pusat</p>
          <p className="text-amber-300 text-[11px] mt-1 font-medium">
            📢 {siteForm.announcement || 'Belum ada pengumuman.'}
          </p>
        </div>
      </div>

      <button
        onClick={() =>
          handleSaveSettings('Pengumuman & Kontak', {
            announcement: siteForm.announcement,
            emergency_contact: siteForm.emergency_contact,
          })
        }
        disabled={isSaving}
        className="w-full py-3 px-4 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
      >
        {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4 stroke-[2.5]" />}
        <span>Simpan Pengaturan Pengumuman & Kontak</span>
      </button>
    </div>
  );
}
