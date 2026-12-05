'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import confetti from 'canvas-confetti';
import {
  Camera,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Calendar,
  Sparkles,
  Clock,
  X,
  History,
  Send,
  Plus,
  HardHat,
  Building,
  Lock,
  WifiOff,
  RotateCcw,
  Save,
} from 'lucide-react';

import { AppHeader } from '@/components/navigation/AppHeader';
import { BottomNav } from '@/components/navigation/BottomNav';
import { SiteCameraCapture } from '@/components/report/SiteCameraCapture';
import { minutesToTime } from '@/components/report/TimeDropdown15';
import { WorkforceBreakdownSection } from '@/components/report/WorkforceBreakdownSection';
import { WeatherTimelineSection } from '@/components/report/WeatherTimelineSection';
import { ReportPhotosSection } from '@/components/report/ReportPhotosSection';
import { ReportHistoryTab } from '@/components/report/ReportHistoryTab';
import { EditReportModal } from '@/components/admin/modals/EditReportModal';

import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase/client';
import {
  WeatherCondition,
  DailySiteReport,
  ProjectSite,
  GeolocationState,
  WorkerCategoryItem,
  ReportPhotoItem,
} from '@/types/attendance';
import { DEFAULT_SITE, MOCK_DAILY_REPORTS } from '@/lib/mock-data';
import {
  formatDateID,
  formatDateTimeID,
  getDayNameID,
  generateWhatsAppReportText,
  toWIBDateString,
} from '@/lib/utils';
import { isWithinGeofence } from '@/lib/geo/haversine';
import {
  autoChainWeatherTimeline,
  timeToMinutes,
  validateWeatherTimeline,
  WeatherTimelineRow,
} from '@/lib/report-weather';

const DEFAULT_STAFF_LIST: WorkerCategoryItem[] = [
  { id: '1', name: 'PM', count: 1, unit: 'orang' },
  { id: '2', name: 'SM', count: 1, unit: 'orang' },
  { id: '3', name: 'Eng', count: 1, unit: 'org' },
  { id: '4', name: 'HSE', count: 2, unit: 'orang' },
  { id: '5', name: 'QS', count: 1, unit: 'orang' },
  { id: '6', name: 'Admin', count: 1, unit: 'orang' },
  { id: '7', name: 'Drafter', count: 1, unit: 'orang' },
  { id: '8', name: 'Spv', count: 2, unit: 'orang' },
  { id: '9', name: 'Survey', count: 1, unit: 'orang' },
  { id: '10', name: 'Ass Survey', count: 2, unit: 'orang' },
  { id: '11', name: 'Logistics', count: 2, unit: 'orang' },
  { id: '12', name: 'Mekanik', count: 1, unit: 'orang' },
  { id: '13', name: 'Security', count: 1, unit: 'orang' },
];

const DEFAULT_MANPOWER_LIST: WorkerCategoryItem[] = [
  { id: '1', name: 'Pekerja Sipil', count: 22, unit: 'orang' },
  { id: '2', name: 'K3', count: 1, unit: 'orang' },
  { id: '3', name: 'Operator Excavator', count: 1, unit: 'orang' },
  { id: '4', name: 'Operator Mobil Cran', count: 1, unit: 'orang' },
];

const DEFAULT_WEATHER_TIMELINE: WeatherTimelineRow[] = [
  { id: '1', startTime: '09:00', endTime: '17:00', condition: 'Cerah' },
];

interface SavedReportDraft {
  workCategory: string;
  workHours: string;
  selectedZone: string;
  workCompleted: string;
  workPlannedTomorrow: string;
  obstacles: string;
  staffList: WorkerCategoryItem[];
  manpowerList: WorkerCategoryItem[];
  weatherTimeline: WeatherTimelineRow[];
  savedAt: string;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [meta, base64] = dataUrl.split(',');
  const mimeMatch = meta?.match(/data:(.*?);base64/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64 || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export default function LaporanPage() {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();
  const isAdmin = user?.role === 'admin' || user?.email?.toLowerCase() === 'felix@salim.bz';

  const [activeSubTab, setActiveSubTab] = useState<'create' | 'history'>('create');
  const [site, setSite] = useState<ProjectSite>(DEFAULT_SITE);
  const [reports, setReports] = useState<DailySiteReport[]>([]);
  const [isLoadingReports, setIsLoadingReports] = useState<boolean>(true);
  const [isOnline, setIsOnline] = useState<boolean>(true);

  // Form Header & Text State
  const [contractorName] = useState<string>('PT. BERCA BUANA SAKTI');
  const [workCategory, setWorkCategory] = useState<string>('PEKERJAAN PERSIAPAN');
  const [reportDate, setReportDate] = useState<string>('');
  const [workDayName, setWorkDayName] = useState<string>('Senin');
  const [workHours, setWorkHours] = useState<string>('Jam 09.00 sd 17.00 WIB');
  const [selectedZone, setSelectedZone] = useState<string>(
    'Area Pondasi Tower Crane & Direksi Keet'
  );
  const [workCompleted, setWorkCompleted] = useState<string>('');
  const [workPlannedTomorrow, setWorkPlannedTomorrow] = useState<string>('');
  const [obstacles, setObstacles] = useState<string>('');

  // Workforce & Weather State
  const [staffList, setStaffList] = useState<WorkerCategoryItem[]>(DEFAULT_STAFF_LIST);
  const [manpowerList, setManpowerList] = useState<WorkerCategoryItem[]>(DEFAULT_MANPOWER_LIST);
  const [weatherTimeline, setWeatherTimeline] = useState<WeatherTimelineRow[]>(
    DEFAULT_WEATHER_TIMELINE
  );

  // Draft Persistence State
  const [draftRestoredAt, setDraftRestoredAt] = useState<string | null>(null);
  const isDraftInitializedRef = useRef<boolean>(false);

  // Auto-resize refs for textareas
  const workCompletedRef = useRef<HTMLTextAreaElement | null>(null);
  const workPlannedTomorrowRef = useRef<HTMLTextAreaElement | null>(null);
  const obstaclesRef = useRef<HTMLTextAreaElement | null>(null);

  const autoResizeTextarea = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, 44)}px`;
  };

  useEffect(() => {
    if (workCompletedRef.current) autoResizeTextarea(workCompletedRef.current);
  }, [workCompleted]);

  useEffect(() => {
    if (workPlannedTomorrowRef.current) autoResizeTextarea(workPlannedTomorrowRef.current);
  }, [workPlannedTomorrow]);

  useEffect(() => {
    if (obstaclesRef.current) autoResizeTextarea(obstaclesRef.current);
  }, [obstacles]);

  // Monitor Online/Offline Status di lapangan
  useEffect(() => {
    const syncOnline = () => setIsOnline(navigator.onLine);
    syncOnline();
    window.addEventListener('online', syncOnline);
    window.addEventListener('offline', syncOnline);
    return () => {
      window.removeEventListener('online', syncOnline);
      window.removeEventListener('offline', syncOnline);
    };
  }, []);

  // Inisialisasi tanggal WIB & pemulihan draft dari localStorage
  const draftStorageKey = user ? `sxy_report_draft_v1_${user.id}` : null;

  useEffect(() => {
    const timer = setTimeout(() => {
      const formattedWib = toWIBDateString(new Date());
      setReportDate(formattedWib);
      setWorkDayName(getDayNameID(formattedWib));

      if (draftStorageKey && !isDraftInitializedRef.current) {
        isDraftInitializedRef.current = true;
        try {
          const raw = localStorage.getItem(draftStorageKey);
          if (raw) {
            const parsed = JSON.parse(raw) as Partial<SavedReportDraft>;
            if (parsed.workCategory) setWorkCategory(parsed.workCategory);
            if (parsed.workHours) setWorkHours(parsed.workHours);
            if (parsed.selectedZone !== undefined) setSelectedZone(parsed.selectedZone);
            if (parsed.workCompleted) setWorkCompleted(parsed.workCompleted);
            if (parsed.workPlannedTomorrow) setWorkPlannedTomorrow(parsed.workPlannedTomorrow);
            if (parsed.obstacles) setObstacles(parsed.obstacles);
            if (Array.isArray(parsed.staffList) && parsed.staffList.length > 0) {
              setStaffList(parsed.staffList);
            }
            if (Array.isArray(parsed.manpowerList) && parsed.manpowerList.length > 0) {
              setManpowerList(parsed.manpowerList);
            }
            if (Array.isArray(parsed.weatherTimeline) && parsed.weatherTimeline.length > 0) {
              setWeatherTimeline(parsed.weatherTimeline);
            }
            if (parsed.workCompleted || parsed.workPlannedTomorrow || parsed.obstacles) {
              setDraftRestoredAt(parsed.savedAt || new Date().toISOString());
            }
          }
        } catch {
          // Abaikan jika localStorage diblokir browser
        }
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [draftStorageKey]);

  // Auto-save draft ke localStorage (debounced 500ms, khusus teks & manpower agar ringan)
  useEffect(() => {
    if (!draftStorageKey || !isDraftInitializedRef.current) return;
    const hasMeaningfulInput = Boolean(
      workCompleted.trim() || workPlannedTomorrow.trim() || obstacles.trim()
    );

    const timer = setTimeout(() => {
      try {
        if (!hasMeaningfulInput) {
          localStorage.removeItem(draftStorageKey);
          setDraftRestoredAt(null);
          return;
        }
        const payload: SavedReportDraft = {
          workCategory,
          workHours,
          selectedZone,
          workCompleted,
          workPlannedTomorrow,
          obstacles,
          staffList,
          manpowerList,
          weatherTimeline,
          savedAt: new Date().toISOString(),
        };
        localStorage.setItem(draftStorageKey, JSON.stringify(payload));
        setDraftRestoredAt(payload.savedAt);
      } catch {
        // Abaikan jika storage penuh
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [
    draftStorageKey,
    workCategory,
    workHours,
    selectedZone,
    workCompleted,
    workPlannedTomorrow,
    obstacles,
    staffList,
    manpowerList,
    weatherTimeline,
  ]);

  const handleResetDraft = () => {
    if (draftStorageKey) {
      try {
        localStorage.removeItem(draftStorageKey);
      } catch {
        // noop
      }
    }
    setWorkCategory('PEKERJAAN PERSIAPAN');
    setWorkHours('Jam 09.00 sd 17.00 WIB');
    setSelectedZone('Area Pondasi Tower Crane & Direksi Keet');
    setWorkCompleted('');
    setWorkPlannedTomorrow('');
    setObstacles('');
    setStaffList(DEFAULT_STAFF_LIST);
    setManpowerList(DEFAULT_MANPOWER_LIST);
    setWeatherTimeline(DEFAULT_WEATHER_TIMELINE);
    setDraftRestoredAt(null);
    setSuccessToast('Draft formulir berhasil dikosongkan.');
    setTimeout(() => setSuccessToast(null), 3000);
  };

  const handleDateChange = (newDate: string) => {
    setReportDate(newDate);
    setWorkDayName(getDayNameID(newDate));
  };

  // Staff & Manpower category actions
  const handleAddStaffCategory = () => {
    setStaffList((prev) => [
      ...prev,
      { id: `staff_${Date.now()}`, name: 'Posisi Baru', count: 1, unit: 'orang' },
    ]);
  };

  const handleUpdateStaff = (
    id: string,
    field: 'name' | 'count' | 'unit',
    val: string | number
  ) => {
    setStaffList((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        if (field === 'count') return { ...item, count: Math.max(0, Number(val) || 0) };
        return { ...item, [field]: val };
      })
    );
  };

  const handleDeleteStaff = (id: string) => {
    setStaffList((prev) => prev.filter((item) => item.id !== id));
  };

  const handleAddManpowerCategory = () => {
    setManpowerList((prev) => [
      ...prev,
      { id: `manpower_${Date.now()}`, name: 'Kategori Baru', count: 1, unit: 'orang' },
    ]);
  };

  const handleUpdateManpower = (
    id: string,
    field: 'name' | 'count' | 'unit',
    val: string | number
  ) => {
    setManpowerList((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        if (field === 'count') return { ...item, count: Math.max(0, Number(val) || 0) };
        return { ...item, [field]: val };
      })
    );
  };

  const handleDeleteManpower = (id: string) => {
    setManpowerList((prev) => prev.filter((item) => item.id !== id));
  };

  const staffTotal = useMemo(
    () => staffList.reduce((acc, curr) => acc + (Number(curr.count) || 0), 0),
    [staffList]
  );

  const manpowerTotal = useMemo(
    () => manpowerList.reduce((acc, curr) => acc + (Number(curr.count) || 0), 0),
    [manpowerList]
  );

  const grandTotalWorkers = useMemo(() => staffTotal + manpowerTotal, [staffTotal, manpowerTotal]);

  const selectedWeather: WeatherCondition = useMemo(() => {
    const hasRain = weatherTimeline.some(
      (t) =>
        t.condition.toLowerCase().includes('hujan') ||
        t.condition.toLowerCase().includes('gerimis')
    );
    return hasRain ? 'rainy' : 'sunny';
  }, [weatherTimeline]);

  const weatherValidation = useMemo(
    () => validateWeatherTimeline(weatherTimeline),
    [weatherTimeline]
  );

  const handleAddWeatherRow = () => {
    const lastRow = weatherTimeline[weatherTimeline.length - 1];
    let nextStart = '17:00';
    let nextEnd = '18:00';
    let nextCondition = 'Hujan';

    if (lastRow) {
      nextStart = lastRow.endTime;
      const lastEndM = timeToMinutes(lastRow.endTime);
      const newEndM = Math.min(22 * 60, lastEndM + 60);
      nextEnd = minutesToTime(newEndM);
      if (nextEnd === nextStart && lastEndM < 22 * 60) {
        nextEnd = minutesToTime(Math.min(22 * 60, lastEndM + 30));
      }
      nextCondition = lastRow.condition === 'Cerah' ? 'Hujan' : 'Cerah';
    }

    setWeatherTimeline((prev) => [
      ...prev,
      {
        id: `weather_${Date.now()}`,
        startTime: nextStart,
        endTime: nextEnd,
        condition: nextCondition,
      },
    ]);
  };

  const handleUpdateWeather = (
    id: string,
    field: 'startTime' | 'endTime' | 'condition',
    val: string
  ) => {
    setWeatherTimeline((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, [field]: val };
        if (field === 'startTime') {
          const startM = timeToMinutes(val);
          const endM = timeToMinutes(updated.endTime);
          if (endM <= startM) {
            updated.endTime = minutesToTime(Math.min(22 * 60, startM + 60));
          }
        }
        return updated;
      })
    );
  };

  const handleDeleteWeather = (id: string) => {
    if (weatherTimeline.length <= 1) return;
    setWeatherTimeline((prev) => prev.filter((item) => item.id !== id));
  };

  const handleAutoChainWeather = () => {
    setWeatherTimeline((prev) => autoChainWeatherTimeline(prev));
    setSuccessToast('Waktu cuaca berhasil dirapatkan berurutan tanpa overlap!');
    setTimeout(() => setSuccessToast(null), 3000);
  };

  // Photos, Modals & Feedback States
  const [progressPhotos, setProgressPhotos] = useState<ReportPhotoItem[]>([]);
  const [isProcessingPhotos, setIsProcessingPhotos] = useState<boolean>(false);
  const [showCamera, setShowCamera] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [copiedWaId, setCopiedWaId] = useState<string | null>(null);

  const [zoomPhotoModal, setZoomPhotoModal] = useState<{
    url: string;
    caption?: string;
    index: number;
    total: number;
  } | null>(null);

  // Reusable Admin Edit & Delete Modal State
  const [editingReport, setEditingReport] = useState<DailySiteReport | null>(null);
  const [deletingReport, setDeletingReport] = useState<DailySiteReport | null>(null);

  // GPS State
  const [geoState, setGeoState] = useState<GeolocationState>({
    status: 'requesting',
    latitude: null,
    longitude: null,
    accuracy: null,
    distanceToSite: null,
    isWithinRadius: false,
  });

  useEffect(() => {
    if (!isAuthLoading && !user) {
      router.push('/login');
    }
  }, [user, isAuthLoading, router]);

  useEffect(() => {
    async function loadSite() {
      const supabase = createClient();
      if (!supabase) return;
      try {
        const { data: siteData } = await supabase
          .from('project_sites')
          .select('*')
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (siteData) setSite(siteData);
      } catch (err) {
        console.warn('Load site error:', err);
      }
    }
    loadSite();
  }, []);

  const fetchReports = useCallback(async () => {
    setIsLoadingReports(true);
    try {
      const res = await fetch('/api/reports?limit=100');
      const json = await res.json();
      if (res.ok && Array.isArray(json.data)) {
        setReports(json.data);
      } else {
        setReports(MOCK_DAILY_REPORTS);
      }
    } catch {
      setReports(MOCK_DAILY_REPORTS);
    } finally {
      setIsLoadingReports(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchReports();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchReports]);

  useEffect(() => {
    if (!('geolocation' in navigator)) {
      const timer = setTimeout(() => {
        setGeoState((prev) => ({
          ...prev,
          status: 'unavailable',
          errorMessage: 'GPS tidak didukung oleh browser.',
        }));
      }, 0);
      return () => clearTimeout(timer);
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        const { isWithin, distanceMeters } = isWithinGeofence(
          latitude,
          longitude,
          site.latitude,
          site.longitude,
          site.radius_meters
        );
        setGeoState({
          status: isWithin ? 'in_range' : 'out_of_range',
          latitude,
          longitude,
          accuracy,
          distanceToSite: distanceMeters,
          isWithinRadius: isWithin,
        });
      },
      (err) => {
        console.warn('Geolocation error:', err);
        setGeoState((prev) => ({
          ...prev,
          status: err.code === 1 ? 'permission_denied' : 'unavailable',
        }));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [site.latitude, site.longitude, site.radius_meters]);

  // Client-Side Compression & Watermarking (max 1080px, JPEG 0.80 untuk hemat kuota & anti-413)
  const processImageWithWatermark = useCallback(
    (file: File, photoIndex: number): Promise<string> => {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (event) => {
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement('canvas');
            const maxDim = 1080;
            let w = img.width;
            let h = img.height;
            if (w > maxDim || h > maxDim) {
              if (w > h) {
                h = Math.round((h * maxDim) / w);
                w = maxDim;
              } else {
                w = Math.round((w * maxDim) / h);
                h = maxDim;
              }
            }
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('Canvas context not available'));
              return;
            }

            ctx.drawImage(img, 0, 0, w, h);

            const timestamp = formatDateTimeID(new Date().toISOString());
            const coordsText =
              geoState.latitude !== null && geoState.longitude !== null
                ? `${geoState.latitude.toFixed(6)}, ${geoState.longitude.toFixed(6)}`
                : `${site.latitude.toFixed(6)}, ${site.longitude.toFixed(6)}`;
            const distText =
              geoState.distanceToSite !== null && geoState.distanceToSite !== undefined
                ? `Jarak: ${Math.round(geoState.distanceToSite)}m`
                : 'Lokasi Site';

            const bannerHeight = 110;
            ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
            ctx.fillRect(0, h - bannerHeight, w, bannerHeight);

            ctx.fillStyle = '#f59e0b';
            ctx.fillRect(0, h - bannerHeight, w, 4);

            ctx.fillStyle = '#fbbf24';
            ctx.font = 'bold 12px sans-serif';
            ctx.fillText(
              `🏛️ YAYASAN GUANG JI • PT. BERCA BUANA SAKTI • DOKUMENTASI #${photoIndex}`,
              16,
              h - bannerHeight + 22
            );

            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 15px sans-serif';
            ctx.fillText(
              `📍 Zona: ${selectedZone || 'Area Proyek'}`,
              16,
              h - bannerHeight + 46
            );

            ctx.font = '12px sans-serif';
            ctx.fillStyle = '#e2e8f0';
            ctx.fillText(
              `👤 ${user?.full_name || 'Pengawas'} (${user?.job_position || 'Staff Lapangan'})`,
              16,
              h - bannerHeight + 68
            );

            ctx.font = '11px monospace';
            ctx.fillStyle = '#94a3b8';
            const weatherSummary = weatherTimeline
              .map(
                (item) =>
                  `${item.startTime.replace(':', '.')} s/d ${item.endTime.replace(':', '.')}: ${item.condition}`
              )
              .join(' • ');

            ctx.fillText(
              `🕒 ${timestamp} WIB • ${weatherSummary ? weatherSummary.slice(0, 32) : 'Cuaca Proyek'} • GPS: ${coordsText} (${distText})`,
              16,
              h - bannerHeight + 90
            );

            resolve(canvas.toDataURL('image/jpeg', 0.8));
          };
          img.onerror = reject;
          img.src = event.target?.result as string;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    },
    [
      geoState.latitude,
      geoState.longitude,
      geoState.distanceToSite,
      site.latitude,
      site.longitude,
      selectedZone,
      user?.full_name,
      user?.job_position,
      weatherTimeline,
    ]
  );

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setIsProcessingPhotos(true);
    setErrorMessage(null);

    try {
      const newItems: ReportPhotoItem[] = [];
      const currentCount = progressPhotos.length;

      for (let i = 0; i < files.length; i++) {
        const watermarkedUrl = await processImageWithWatermark(files[i], currentCount + i + 1);
        newItems.push({
          id: `photo_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 6)}`,
          url: watermarkedUrl,
          caption: '',
        });
      }

      setProgressPhotos((prev) => [...prev, ...newItems]);
      setSuccessToast(
        `${files.length} foto berhasil dikompresi & dicetak watermark GPS! Silakan beri keterangan.`
      );
      setTimeout(() => setSuccessToast(null), 4000);
    } catch (err) {
      console.error('Gallery processing error:', err);
      setErrorMessage('Terjadi kendala saat memproses beberapa foto dari galeri.');
    } finally {
      setIsProcessingPhotos(false);
      e.target.value = '';
    }
  };

  const handleUpdateCaption = (photoId: string, caption: string) => {
    setProgressPhotos((prev) =>
      prev.map((item) => (item.id === photoId ? { ...item, caption } : item))
    );
  };

  const handleDeletePhoto = (photoId: string) => {
    setProgressPhotos((prev) => prev.filter((item) => item.id !== photoId));
  };

  const handleCopyWhatsApp = (report: DailySiteReport) => {
    const waText = generateWhatsAppReportText(report);
    navigator.clipboard.writeText(waText);
    setCopiedWaId(report.id);
    setSuccessToast(
      'Format Laporan WhatsApp berhasil disalin ke clipboard! Siap dipaste ke grup WA.'
    );
    setTimeout(() => {
      setCopiedWaId(null);
      setSuccessToast(null);
    }, 4000);
  };

  const handleShareWhatsApp = (report: DailySiteReport) => {
    const waText = generateWhatsAppReportText(report);
    window.open(`https://wa.me/?text=${encodeURIComponent(waText)}`, '_blank');
  };

  const handleUpdateReportSubmit = async (data: {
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
  }) => {
    if (!editingReport || !user) return;
    const res = await fetch('/api/reports', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: editingReport.id,
        reportDate: data.reportDate,
        workDayName: data.workDayName,
        workHours: data.workHours,
        zoneName: data.zoneName.trim(),
        workCategory: data.workCategory,
        workCompleted: data.workCompleted.trim(),
        workPlannedTomorrow: data.workPlannedTomorrow.trim(),
        obstacles: data.obstacles.trim(),
        weatherCondition: data.weatherCondition,
        staffTotal: data.staffTotal,
        manpowerTotal: data.manpowerTotal,
        totalWorkers: data.staffTotal + data.manpowerTotal,
      }),
    });

    const resJson = await res.json();
    if (!res.ok) throw new Error(resJson.error || 'Gagal mengubah laporan.');

    const updated = resJson.data;
    setReports((prev) =>
      prev.map((r) => (r.id === editingReport.id ? { ...r, ...updated } : r))
    );
    setEditingReport(null);
    setSuccessToast(`Laporan tanggal ${data.reportDate} berhasil diperbarui!`);
    setTimeout(() => setSuccessToast(null), 4000);
  };

  const handleDeleteReportConfirm = async (targetReport: DailySiteReport) => {
    const res = await fetch(`/api/reports?id=${encodeURIComponent(targetReport.id)}`, {
      method: 'DELETE',
    });
    const resJson = await res.json();
    if (!res.ok) throw new Error(resJson.error || 'Gagal menghapus laporan.');

    setReports((prev) => prev.filter((r) => r.id !== targetReport.id));
    setDeletingReport(null);
    setSuccessToast('Laporan harian berhasil dihapus.');
    setTimeout(() => setSuccessToast(null), 3000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!isOnline) {
      setErrorMessage(
        'Koneksi internet perangkat sedang terputus. Draft laporan Anda sudah aman tersimpan; silakan kirim kembali saat sinyal kembali stabil.'
      );
      return;
    }

    if (!selectedZone.trim()) {
      setErrorMessage('Wajib mengisi nama zona / lokasi pekerjaan.');
      document.getElementById('zone-input-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    if (!workCompleted.trim()) {
      setErrorMessage('Harap isi ringkasan pekerjaan yang telah diselesaikan hari ini.');
      document.getElementById('work-completed-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    if (!weatherValidation.isValid) {
      setErrorMessage(
        weatherValidation.generalError ||
          'Periode cuaca lapangan tumpang tindih (overlapping) atau jam selesai mendahului jam mulai.'
      );
      document.getElementById('weather-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    if (progressPhotos.length === 0) {
      setErrorMessage('Wajib melampirkan minimal 1 foto dokumentasi progres lapangan.');
      document.getElementById('photo-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      // Kirim via FormData biner agar cepat & bebas batas payload JSON Base64
      const formData = new FormData();
      const metadataPayload = {
        reporterId: user.id,
        siteId: site.id,
        reportDate,
        workDayName,
        workHours,
        contractorName,
        zoneName: selectedZone.trim(),
        workCategory,
        staffBreakdown: staffList,
        manpowerBreakdown: manpowerList,
        staffTotal,
        manpowerTotal,
        totalWorkers: grandTotalWorkers,
        weatherCondition: selectedWeather,
        weatherTimeline: weatherTimeline.map((item) => ({
          start_time: item.startTime,
          end_time: item.endTime,
          time_range: `${item.startTime.replace(':', '.')} s/d ${item.endTime.replace(':', '.')}`,
          condition: item.condition,
        })),
        workerHeadcount: manpowerTotal,
        workCompleted: workCompleted.trim(),
        workPlannedTomorrow: workPlannedTomorrow.trim(),
        obstacles: obstacles.trim(),
        latitude: geoState.latitude || site.latitude,
        longitude: geoState.longitude || site.longitude,
      };

      formData.append('payload', JSON.stringify(metadataPayload));
      formData.append(
        'captions',
        JSON.stringify(progressPhotos.map((p) => p.caption || ''))
      );

      progressPhotos.forEach((photo, idx) => {
        const blob = dataUrlToBlob(photo.url);
        formData.append('photos', blob, `report-photo-${idx + 1}.jpg`);
      });

      const res = await fetch('/api/reports', {
        method: 'POST',
        body: formData,
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Gagal mengirim laporan harian.');
      }

      if (json.data) {
        setReports((prev) => [json.data, ...prev]);
      }

      // Bersihkan draft tersimpan setelah berhasil kirim
      if (draftStorageKey) {
        try {
          localStorage.removeItem(draftStorageKey);
        } catch {
          // noop
        }
      }
      setDraftRestoredAt(null);

      confetti({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.6 },
      });

      setSuccessToast('Laporan Harian Proyek (BBS & Guang Ming) berhasil disimpan & disinkronisasi!');
      setTimeout(() => setSuccessToast(null), 5000);

      setWorkCompleted('');
      setWorkPlannedTomorrow('');
      setObstacles('');
      setProgressPhotos([]);
      void fetchReports();
      setActiveSubTab('history');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan sistem';
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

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

      <main className="max-w-md mx-auto px-4 pt-3.5 space-y-4">
        {/* Offline Resilience Banner */}
        {!isOnline && (
          <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2.5">
            <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-bold">Mode Offline Terdeteksi</p>
              <p className="text-[11px] opacity-90">
                Sinyal internet di lokasi proyek sedang terputus. Isian laporan Anda tetap tersimpan otomatis di perangkat ini.
              </p>
            </div>
          </div>
        )}

        {/* Banner Identitas Resmi Laporan Harian */}
        <div className="px-3.5 py-3 rounded-2xl bg-gradient-to-r from-amber-500/20 via-blue-500/15 to-transparent border border-amber-500/30 dark:border-amber-500/25 shadow-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-extrabold tracking-wider uppercase text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
              <Building className="w-3.5 h-3.5" />
              Sekolah GJ - Guang Ming Pusat
            </span>
            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
              {workHours}
            </span>
          </div>
          <h2 className="text-xs font-black text-slate-900 dark:text-white">
            Laporan Harian Kontraktor: {contractorName}
          </h2>
          <p className="text-[10px] text-slate-600 dark:text-slate-400">
            Format resmi sinkronisasi pesan WhatsApp & arsip dokumentasi progres ber-watermark.
          </p>
        </div>

        {/* Success Toast */}
        {successToast && (
          <div className="p-3 bg-emerald-600 text-white rounded-xl text-xs font-semibold flex items-center gap-2 shadow-lg animate-in fade-in slide-in-from-top duration-300">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="flex-1">{successToast}</span>
            <button onClick={() => setSuccessToast(null)} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Tab Switcher */}
        <div className="grid grid-cols-2 p-1 bg-slate-200/80 dark:bg-slate-900 rounded-2xl border border-slate-300/60 dark:border-slate-800">
          <button
            onClick={() => setActiveSubTab('create')}
            className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeSubTab === 'create'
                ? 'bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-400 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            Input Laporan Harian
          </button>
          <button
            onClick={() => setActiveSubTab('history')}
            className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeSubTab === 'history'
                ? 'bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-400 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Riwayat & WhatsApp
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
              {reports.length}
            </span>
          </button>
        </div>

        {/* SUBTAB 1: INPUT LAPORAN HARIAN */}
        {activeSubTab === 'create' && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Auto-Save Draft Status Bar */}
            {draftRestoredAt && (
              <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-between text-[11px] text-emerald-800 dark:text-emerald-300">
                <span className="flex items-center gap-1.5 font-medium">
                  <Save className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  Draft laporan tersimpan otomatis
                </span>
                <button
                  type="button"
                  onClick={handleResetDraft}
                  className="text-[10px] font-bold text-slate-500 hover:text-rose-500 dark:text-slate-400 dark:hover:text-rose-400 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset Draft
                </button>
              </div>
            )}

            {errorMessage && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-xl text-rose-700 dark:text-rose-400 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Seleksi Tanggal & Backdate (Khusus Admin) */}
            {isAdmin ? (
              <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent p-3.5 rounded-2xl border border-amber-500/30 dark:border-amber-500/25 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    Tanggal Pelaksanaan Pekerjaan
                  </label>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-amber-500" />
                    Admin: Backdate Aktif
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                      Pilih Tanggal:
                    </label>
                    <input
                      type="date"
                      value={reportDate}
                      onChange={(e) => handleDateChange(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-bold rounded-xl border border-amber-500/40 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                      Hari Pelaksanaan:
                    </label>
                    <input
                      type="text"
                      value={workDayName}
                      onChange={(e) => setWorkDayName(e.target.value)}
                      placeholder="Senin / Selasa / dll"
                      className="w-full px-2.5 py-1.5 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  </div>
                </div>
                <p className="text-[10px] text-amber-700 dark:text-amber-400/90 leading-tight">
                  Laporan akan tercatat sebagai pekerjaan tanggal{' '}
                  <strong>{reportDate ? formatDateID(reportDate) : 'Hari Ini'}</strong>.
                </p>
              </div>
            ) : (
              <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Calendar className="w-4 h-4 text-amber-500 shrink-0" />
                  <div>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Hari {workDayName}, {reportDate ? formatDateID(reportDate) : 'Hari Ini'}
                    </p>
                    <p className="text-[10px] text-slate-400">Tanggal Hari Ini (Otomatis WIB)</p>
                  </div>
                </div>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center gap-1 border border-slate-200 dark:border-slate-700">
                  <Lock className="w-2.5 h-2.5" />
                  Staff
                </span>
              </div>
            )}

            {/* 1. Kategori & Rincian Pekerjaan */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-3.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <HardHat className="w-4 h-4 text-amber-500" />
                  Kategori Pekerjaan
                </label>
                <input
                  type="text"
                  value={workCategory}
                  onChange={(e) => setWorkCategory(e.target.value.toUpperCase())}
                  placeholder="PEKERJAAN PERSIAPAN"
                  className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 text-right uppercase focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-500" />
                  Waktu Kerja:
                </label>
                <select
                  value={workHours}
                  onChange={(e) => setWorkHours(e.target.value)}
                  className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer"
                >
                  <option value="Jam 09.00 sd 17.00 WIB">Jam 09.00 sd 17.00 WIB (Normal)</option>
                  <option value="Jam 08.00 sd 17.00 WIB">Jam 08.00 sd 17.00 WIB</option>
                  <option value="Jam 09.00 sd 15.30 WIB">Jam 09.00 sd 15.30 WIB (Hujan Sore)</option>
                  <option value="Jam 09.00 sd 21.00 WIB">Jam 09.00 sd 21.00 WIB (Lembur)</option>
                  <option value="Jam 09.00 sd 22.00 WIB">Jam 09.00 sd 22.00 WIB (Lembur Cor)</option>
                </select>
              </div>

              <div id="zone-input-section" className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-500" />
                    Zona / Lokasi Pekerjaan <span className="text-rose-500">*</span>
                  </label>
                  {selectedZone && (
                    <button
                      type="button"
                      onClick={() => setSelectedZone('')}
                      className="text-[10px] text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                    >
                      Bersihkan
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  required
                  value={selectedZone}
                  onChange={(e) => setSelectedZone(e.target.value)}
                  placeholder="Ketik lokasi spesifik (contoh: Area Pondasi Tower Crane, Direksi Keet...)"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div id="work-completed-section">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Daftar Pekerjaan Yang Dilakukan Hari Ini <span className="text-rose-500">*</span>
                </label>
                <textarea
                  ref={workCompletedRef}
                  required
                  value={workCompleted}
                  onChange={(e) => {
                    setWorkCompleted(e.target.value);
                    autoResizeTextarea(e.currentTarget);
                  }}
                  rows={4}
                  placeholder={
                    '1. Pekerjaan pemasangan bekisting Pondasi Tower Crane\n2. Pembuatan direksi keet kontraktor...'
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 leading-relaxed overflow-hidden resize-none transition-[height] duration-75 min-h-[96px]"
                />
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                  Format bernomor (1, 2, 3..) otomatis tersusun rapi saat disalin ke WhatsApp grup.
                </p>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Rencana Pekerjaan Besok
                </label>
                <textarea
                  ref={workPlannedTomorrowRef}
                  value={workPlannedTomorrow}
                  onChange={(e) => {
                    setWorkPlannedTomorrow(e.target.value);
                    autoResizeTextarea(e.currentTarget);
                  }}
                  rows={2}
                  placeholder={
                    '1. Pengecoran pondasi tower crane\n2. Penyelesaian atap direksi keet...'
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 leading-relaxed overflow-hidden resize-none transition-[height] duration-75 min-h-[58px]"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Kendala / Catatan Lapangan
                </label>
                <textarea
                  ref={obstaclesRef}
                  value={obstacles}
                  onChange={(e) => {
                    setObstacles(e.target.value);
                    autoResizeTextarea(e.currentTarget);
                  }}
                  rows={2}
                  placeholder="Hujan jam 15.30 memperlambat mobilisasi material semen ke barak..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 leading-relaxed overflow-hidden resize-none transition-[height] duration-75 min-h-[58px]"
                />
              </div>
            </div>

            {/* 2. Tenaga Kerja (Manpower & Staff BBS) */}
            <WorkforceBreakdownSection
              contractorName={contractorName}
              staffList={staffList}
              manpowerList={manpowerList}
              staffTotal={staffTotal}
              manpowerTotal={manpowerTotal}
              grandTotalWorkers={grandTotalWorkers}
              onAddStaff={handleAddStaffCategory}
              onUpdateStaff={handleUpdateStaff}
              onDeleteStaff={handleDeleteStaff}
              onAddManpower={handleAddManpowerCategory}
              onUpdateManpower={handleUpdateManpower}
              onDeleteManpower={handleDeleteManpower}
            />

            {/* 3. Catatan Cuaca Lapangan */}
            <WeatherTimelineSection
              weatherTimeline={weatherTimeline}
              weatherValidation={weatherValidation}
              onAddWeatherRow={handleAddWeatherRow}
              onUpdateWeather={handleUpdateWeather}
              onDeleteWeather={handleDeleteWeather}
              onAutoChainWeather={handleAutoChainWeather}
            />

            {/* 4. Foto Progres Multiple & Keterangan */}
            <ReportPhotosSection
              progressPhotos={progressPhotos}
              isProcessingPhotos={isProcessingPhotos}
              onGalleryUpload={handleGalleryUpload}
              onOpenCamera={() => setShowCamera(true)}
              onUpdateCaption={handleUpdateCaption}
              onDeletePhoto={handleDeletePhoto}
              onZoomPhoto={setZoomPhotoModal}
            />

            {progressPhotos.length === 0 && !errorMessage && (
              <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl text-amber-700 dark:text-amber-300 text-xs flex items-center gap-2">
                <Camera className="w-4 h-4 shrink-0 text-amber-500" />
                <span>
                  Lampirkan minimal 1 foto progres (via Kamera atau Galeri di atas) untuk mengirim laporan.
                </span>
              </div>
            )}

            {!weatherValidation.isValid && !errorMessage && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 rounded-xl text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>Catatan cuaca belum valid: {weatherValidation.generalError}</span>
              </div>
            )}

            {/* Tombol Kirim Laporan */}
            <button
              type="submit"
              disabled={isSubmitting}
              className={`w-full py-3.5 px-4 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer ${
                isSubmitting
                  ? 'bg-slate-300 dark:bg-slate-800 text-slate-500 cursor-not-allowed shadow-none'
                  : 'bg-gradient-to-r from-amber-500 via-amber-600 to-amber-500 hover:from-amber-400 hover:to-amber-500 text-slate-950 shadow-amber-500/20 active:scale-98'
              }`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-slate-950" />
                  Menyimpan & Mengunggah Laporan ({progressPhotos.length} Foto)...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Kirim Laporan Harian ({progressPhotos.length} Foto Progres)
                </>
              )}
            </button>
          </form>
        )}

        {/* SUBTAB 2: RIWAYAT & SALIN KE WHATSAPP */}
        {activeSubTab === 'history' && (
          <ReportHistoryTab
            reports={reports}
            isLoadingReports={isLoadingReports}
            isAdmin={isAdmin}
            copiedWaId={copiedWaId}
            onCopyWhatsApp={handleCopyWhatsApp}
            onShareWhatsApp={handleShareWhatsApp}
            onEditReport={(rep) => setEditingReport(rep)}
          />
        )}
      </main>

      {/* Modal Kamera Dokumentasi Lapangan */}
      {showCamera && (
        <SiteCameraCapture
          staffName={user.full_name}
          jobPosition={user.job_position || 'Staff Lapangan'}
          zoneName={selectedZone}
          weatherCondition={selectedWeather}
          latitude={geoState.latitude || site.latitude}
          longitude={geoState.longitude || site.longitude}
          distanceMeters={geoState.distanceToSite}
          siteName={site.name}
          onPhotoCaptured={(photo) => {
            setProgressPhotos((prev) => [
              ...prev,
              {
                id: `photo_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                url: photo,
                caption: '',
              },
            ]);
            setShowCamera(false);
            setSuccessToast('Foto kamera berhasil ditambahkan! Silakan beri keterangan foto.');
            setTimeout(() => setSuccessToast(null), 4000);
          }}
          onCancel={() => setShowCamera(false)}
        />
      )}

      {/* Modal Zoom Single Photo dari Input Form */}
      {zoomPhotoModal && (
        <div className="fixed inset-0 z-50 bg-black/95 flex flex-col justify-between p-4 backdrop-blur-md animate-in fade-in duration-200">
          <div className="flex items-center justify-between text-white z-10 bg-slate-900/80 px-4 py-2.5 rounded-2xl border border-slate-800">
            <div>
              <h3 className="text-xs font-bold">
                Inspeksi Foto #{zoomPhotoModal.index} dari {zoomPhotoModal.total}
              </h3>
              <p className="text-[10px] text-slate-400">
                {selectedZone || 'Area Proyek'} • GPS Watermarked
              </p>
            </div>
            <button
              onClick={() => setZoomPhotoModal(null)}
              className="p-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="relative flex-1 flex items-center justify-center my-3 overflow-hidden rounded-2xl bg-black border border-slate-800">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomPhotoModal.url}
              alt="Inspeksi Foto"
              className="max-h-full max-w-full object-contain"
            />
          </div>

          {zoomPhotoModal.caption && (
            <div className="bg-slate-900/90 text-white p-3.5 rounded-2xl border border-slate-800 text-xs">
              <span className="text-[10px] text-amber-400 font-bold uppercase block mb-0.5">
                Keterangan Foto:
              </span>
              <p className="text-slate-200 text-xs leading-relaxed">{zoomPhotoModal.caption}</p>
            </div>
          )}
        </div>
      )}

      {/* Reusable Edit & Delete Report Modal (Khusus Admin) */}
      {(editingReport || deletingReport) && (
        <EditReportModal
          key={editingReport?.id || deletingReport?.id || 'report-modal'}
          editingReport={editingReport}
          deletingReport={deletingReport}
          onCloseEdit={() => setEditingReport(null)}
          onCloseDelete={() => setDeletingReport(null)}
          onRequestDelete={(rep) => {
            setEditingReport(null);
            setDeletingReport(rep);
          }}
          onConfirmDelete={handleDeleteReportConfirm}
          onSubmitEdit={handleUpdateReportSubmit}
        />
      )}

      <BottomNav userRole={user.role} />
    </div>
  );
}
