'use client';

import React from 'react';
import Image from 'next/image';
import { X } from 'lucide-react';

export interface SelectedPhotoData {
  url: string;
  title: string;
  subtitle?: string;
  time?: string;
  staffName?: string;
}

interface PhotoLightboxModalProps {
  photo: SelectedPhotoData | string | null;
  onClose: () => void;
}

export function PhotoLightboxModal({ photo, onClose }: PhotoLightboxModalProps) {
  if (!photo) return null;

  const photoUrl = typeof photo === 'string' ? photo : photo.url;
  const title =
    typeof photo === 'object' && photo.title
      ? photo.title
      : 'Bukti Foto Absensi Lapangan • Yayasan Guang Ji';
  const staffName = typeof photo === 'object' ? photo.staffName : undefined;
  const time = typeof photo === 'object' ? photo.time : undefined;
  const subtitle =
    typeof photo === 'object' && photo.subtitle
      ? photo.subtitle
      : 'Foto terverifikasi dengan cap satelit GPS dan stempel koordinat presisi.';

  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-4">
      <button
        onClick={onClose}
        className="absolute top-4 right-4 p-2.5 rounded-full bg-slate-800 text-white hover:bg-slate-700 cursor-pointer"
        aria-label="Tutup Pratinjau Foto"
      >
        <X className="w-5 h-5" />
      </button>
      <div className="max-w-md w-full bg-slate-900 rounded-2xl overflow-hidden shadow-2xl border border-amber-500/30">
        <div className="relative w-full max-h-[75vh] h-[480px] bg-black">
          {photoUrl.startsWith('data:') ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photoUrl}
              alt="Foto Absensi"
              className="w-full h-full object-contain"
            />
          ) : (
            <Image
              src={photoUrl}
              alt="Foto Absensi"
              fill
              unoptimized
              className="object-contain"
            />
          )}
        </div>
        <div className="p-4 bg-slate-900 text-white text-xs space-y-1">
          <p className="font-bold text-amber-400">{title}</p>
          {staffName && (
            <p className="text-white font-medium text-xs">
              {staffName} {time ? `• ${time}` : ''}
            </p>
          )}
          <p className="text-slate-400 text-[11px]">{subtitle}</p>
        </div>
      </div>
    </div>
  );
}
