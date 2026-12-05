'use client';

import React, { useRef } from 'react';
import {
  Camera,
  CheckCircle2,
  Edit3,
  ImagePlus,
  Loader2,
  MapPin,
  Trash2,
  ZoomIn,
} from 'lucide-react';
import { ReportPhotoItem } from '@/types/attendance';

const CAPTION_SUGGESTIONS = [
  'Bekisting Pondasi TC',
  'Direksi Keet Kontraktor',
  'Barak Pekerja',
  'Test Mix Beton Mixindo',
  'Pembesian Tulangan',
  'Pengecoran Fisik',
  'Mobilisasi Alat Berat',
];

interface ReportPhotosSectionProps {
  progressPhotos: ReportPhotoItem[];
  isProcessingPhotos: boolean;
  onGalleryUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onOpenCamera: () => void;
  onUpdateCaption: (photoId: string, caption: string) => void;
  onDeletePhoto: (photoId: string) => void;
  onZoomPhoto: (data: {
    url: string;
    caption?: string;
    index: number;
    total: number;
  }) => void;
}

export function ReportPhotosSection({
  progressPhotos,
  isProcessingPhotos,
  onGalleryUpload,
  onOpenCamera,
  onUpdateCaption,
  onDeletePhoto,
  onZoomPhoto,
}: ReportPhotosSectionProps) {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div
      id="photo-section"
      className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-3.5"
    >
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={onGalleryUpload}
      />

      <div className="flex items-center justify-between">
        <div>
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Camera className="w-4 h-4 text-amber-500" />
            Foto Progres Lapangan & Keterangan <span className="text-rose-500">*</span>
          </label>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            Bisa upload banyak foto (multiple) disertai keterangan pada tiap foto
          </p>
        </div>
        {progressPhotos.length > 0 && (
          <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 rounded-full border border-emerald-500/30 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {progressPhotos.length} Foto Siap
          </span>
        )}
      </div>

      {isProcessingPhotos && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-400">
          <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
          <span>Sedang mengompresi & mencetak watermark GPS ke semua foto...</span>
        </div>
      )}

      {progressPhotos.length === 0 ? (
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="w-full py-6 border-2 border-dashed border-amber-500/50 hover:border-amber-500 bg-amber-500/5 hover:bg-amber-500/10 rounded-2xl flex flex-col items-center justify-center gap-2 text-amber-700 dark:text-amber-400 transition-all cursor-pointer group"
          >
            <div className="p-3.5 rounded-2xl bg-amber-500/20 text-amber-600 dark:text-amber-400 group-hover:scale-105 transition-transform">
              <ImagePlus className="w-7 h-7" />
            </div>
            <div className="text-center px-4">
              <span className="text-xs font-extrabold block text-slate-900 dark:text-white">
                Pilih Foto Progres dari Galeri (Bisa Pilih Banyak)
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-1">
                Pilih beberapa foto sekaligus dari album HP • Otomatis dikompresi & dicetak watermark GPS
              </span>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
            <span className="text-[10px] text-slate-400 uppercase font-semibold">atau</span>
            <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
          </div>

          <button
            type="button"
            onClick={onOpenCamera}
            className="w-full py-2.5 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 text-amber-500" />
            <span>Ambil Foto Langsung dengan Kamera</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          <div className="space-y-3">
            {progressPhotos.map((photo, pIdx) => (
              <div
                key={photo.id}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 space-y-2.5"
              >
                <div className="relative rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-black aspect-video flex items-center justify-center group">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.url}
                    alt={`Foto Dokumentasi #${pIdx + 1}`}
                    className="w-full h-full object-contain"
                  />
                  <div className="absolute top-2 left-2 flex items-center gap-1.5">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-black/80 text-amber-400 border border-amber-500/30">
                      Foto #{pIdx + 1}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-black/80 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                      <MapPin className="w-2.5 h-2.5" />
                      GPS Watermarked
                    </span>
                  </div>

                  <div className="absolute top-2 right-2 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onZoomPhoto({
                          url: photo.url,
                          caption: photo.caption,
                          index: pIdx + 1,
                          total: progressPhotos.length,
                        })
                      }
                      className="p-1.5 rounded-lg bg-black/70 hover:bg-black text-white text-xs transition-colors cursor-pointer"
                      title="Perbesar Foto"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePhoto(photo.id)}
                      className="p-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white transition-colors cursor-pointer"
                      title="Hapus Foto Ini"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                      <Edit3 className="w-3 h-3 text-amber-500" />
                      Keterangan Foto #{pIdx + 1}:
                    </label>
                    <span className="text-[9px] text-slate-400">
                      {photo.caption ? `${photo.caption.length} karakter` : 'Silakan beri deskripsi'}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={photo.caption}
                    onChange={(e) => onUpdateCaption(photo.id, e.target.value)}
                    placeholder="Contoh: Pekerjaan pemasangan bekisting Pondasi Tower Crane..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />

                  <div className="flex items-center gap-1 flex-wrap pt-0.5">
                    <span className="text-[9px] text-slate-400 font-semibold">Saran:</span>
                    {CAPTION_SUGGESTIONS.map((sug) => (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => {
                          if (!photo.caption.trim()) {
                            onUpdateCaption(photo.id, sug);
                          } else if (!photo.caption.includes(sug)) {
                            onUpdateCaption(photo.id, `${photo.caption} - ${sug}`);
                          }
                        }}
                        className="px-2 py-0.5 rounded text-[9px] bg-white dark:bg-slate-900 hover:bg-amber-100 dark:hover:bg-amber-950/40 text-slate-600 dark:text-slate-300 hover:text-amber-700 dark:hover:text-amber-400 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                      >
                        + {sug}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="py-2.5 px-3 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-xs font-bold rounded-xl border border-amber-500/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>+ Tambah dari Galeri</span>
            </button>

            <button
              type="button"
              onClick={onOpenCamera}
              className="py-2.5 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-amber-500" />
              <span>+ Ambil Kamera</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
