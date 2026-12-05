import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type {
  AttendanceStatus,
  DailySiteReport,
  WorkerCategoryItem,
  WeatherTimelineItem,
  ReportPhotoItem,
} from '@/types/attendance';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const WIB_TIMEZONE = 'Asia/Jakarta';
const INDONESIAN_DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

/**
 * Mengonversi Date atau ISO string apa pun menjadi tanggal kalender WIB ('YYYY-MM-DD').
 * Mencegah bug absensi sebelum jam 07:00 WIB tercatat di hari sebelumnya (UTC).
 */
export function toWIBDateString(input?: string | Date): string {
  try {
    if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
      return input.trim();
    }
    const date = input ? new Date(input) : new Date();
    if (Number.isNaN(date.getTime())) return '';
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: WIB_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (year && month && day) return `${year}-${month}-${day}`;
    return '';
  } catch {
    return '';
  }
}

/**
 * Menghasilkan batas awal & akhir hari dalam zona waktu WIB (00:00:00.000+07:00 s/d 23:59:59.999+07:00)
 * dalam format UTC ISO untuk query range Supabase yang akurat.
 */
export function getWIBDayBoundsISO(wibDateStr?: string): {
  dateStr: string;
  startISO: string;
  endISO: string;
} {
  const dateStr =
    wibDateStr && /^\d{4}-\d{2}-\d{2}$/.test(wibDateStr)
      ? wibDateStr
      : toWIBDateString(new Date());
  const startISO = new Date(`${dateStr}T00:00:00.000+07:00`).toISOString();
  const endISO = new Date(`${dateStr}T23:59:59.999+07:00`).toISOString();
  return { dateStr, startISO, endISO };
}

/**
 * Mengambil komponen waktu (tahun, bulan 0-11, tanggal, jam, menit, nama hari) dalam WIB.
 */
export function getWIBParts(input?: string | Date): {
  year: number;
  monthIndex: number;
  day: number;
  hour: number;
  minute: number;
  dayNameID: string;
} {
  const date = input ? new Date(input) : new Date();
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: WIB_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const getVal = (type: string) => parts.find((p) => p.type === type)?.value || '0';
  const year = Number(getVal('year'));
  const monthIndex = Math.max(0, Number(getVal('month')) - 1);
  const day = Number(getVal('day'));
  const rawHour = Number(getVal('hour'));
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(getVal('minute'));

  const weekdayMap: Record<string, string> = {
    Sun: 'Minggu',
    Mon: 'Senin',
    Tue: 'Selasa',
    Wed: 'Rabu',
    Thu: 'Kamis',
    Fri: 'Jumat',
    Sat: 'Sabtu',
  };
  const wkShort = parts.find((p) => p.type === 'weekday')?.value || 'Mon';
  const dayNameID = weekdayMap[wkShort] || INDONESIAN_DAYS[date.getDay()] || 'Senin';

  return { year, monthIndex, day, hour, minute, dayNameID };
}

export function parseTimeToMinutes(timeStr?: string, fallbackMinutes: number = 8 * 60): number {
  if (!timeStr) return fallbackMinutes;
  const cleaned = timeStr.trim().replace('.', ':');
  const [hStr, mStr] = cleaned.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return fallbackMinutes;
  return h * 60 + m;
}

/**
 * Menentukan status presensi masuk ('present' atau 'late') berdasarkan jam kerja site & toleransi menit dalam WIB.
 */
export function determineCheckInStatus(
  checkInTime: Date | string,
  workStartTime: string = '08:00',
  lateToleranceMinutes: number = 15
): 'present' | 'late' {
  const { hour, minute } = getWIBParts(checkInTime);
  const checkInMinutes = hour * 60 + minute;
  const startMinutes = parseTimeToMinutes(workStartTime, 8 * 60);
  const tolerance = Number.isFinite(Number(lateToleranceMinutes))
    ? Math.max(0, Number(lateToleranceMinutes))
    : 15;

  return checkInMinutes > startMinutes + tolerance ? 'late' : 'present';
}

/**
 * Menentukan status saat check-out: pertahankan 'late' jika masuk terlambat;
 * jika tepat waktu dan lewat >= 30 menit dari jam pulang resmi (serta allowOvertime aktif), tandai 'overtime'.
 */
export function determineCheckOutStatus(
  currentStatus: AttendanceStatus,
  checkOutTime: Date | string,
  workEndTime: string = '17:00',
  allowOvertime: boolean = true
): AttendanceStatus {
  if (currentStatus === 'late') return 'late';
  if (!allowOvertime) return currentStatus;

  const { hour, minute } = getWIBParts(checkOutTime);
  const checkOutMinutes = hour * 60 + minute;
  const endMinutes = parseTimeToMinutes(workEndTime, 17 * 60);

  if (checkOutMinutes >= endMinutes + 30) {
    return 'overtime';
  }
  return currentStatus || 'present';
}

export function isPunctualStatus(status?: string): boolean {
  return status === 'present' || status === 'overtime';
}

export function getAttendanceStatusLabel(status?: string): string {
  switch (status) {
    case 'late':
      return 'Terlambat';
    case 'overtime':
      return 'Tepat Waktu (Lembur)';
    case 'early_leave':
      return 'Pulang Cepat';
    case 'present':
    default:
      return 'Tepat Waktu';
  }
}

/**
 * Sanitasi nilai sel CSV agar aman dibuka di Excel / Google Sheets (escape kutip ganda & baris baru).
 */
export function escapeCsvCell(val: string | number | boolean | null | undefined): string {
  if (val === null || val === undefined) return '""';
  if (typeof val === 'number') return String(val);
  const str = String(val).replace(/\r?\n/g, ' ').trim();
  return `"${str.replace(/"/g, '""')}"`;
}

export function formatDateTimeID(isoString: string): string {
  try {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return isoString;
  }
}

export function formatTimeID(isoString: string): string {
  try {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return '--:--';
  }
}

export function formatDateID(isoString: string): string {
  try {
    const normalized = /^\d{4}-\d{2}-\d{2}$/.test(isoString.trim())
      ? `${isoString.trim()}T12:00:00+07:00`
      : isoString;
    const date = new Date(normalized);
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return isoString;
  }
}

export function getDayNameID(dateStr: string): string {
  try {
    const normalized = dateStr.includes('T') ? dateStr : `${dateStr}T12:00:00+07:00`;
    return getWIBParts(normalized).dayNameID;
  } catch {
    return 'Senin';
  }
}

export function generateWhatsAppReportText(report: Partial<DailySiteReport>): string {
  const dayName = report.work_day_name || 'Selasa';
  const workHours = report.work_hours || 'Jam 08.00 sd 17.00 WIB';
  const contractor = report.contractor_name || 'PT. BERCA BUANA SAKTI';
  const category = report.work_category || 'PEKERJAAN PERSIAPAN';

  let text = `Selamat sore dengan ini kami kirimkan update Laporan Harian Proyek Pembangunan Gedung Sekolah GJ - Guang Ming Pusat\n`;
  text += `Hari ${dayName}  : ${formatDateID(report.report_date || report.created_at || new Date().toISOString())}\n`;
  text += `Waktu Kerja : ${workHours}\n\n`;
  text += `Karyawan staff dan pekerja Harian.\n\n`;

  text += `${category} :\n`;
  if (report.work_items && Array.isArray(report.work_items) && report.work_items.length > 0) {
    (report.work_items as string[]).forEach((item: string, idx: number) => {
      text += `${idx + 1}. ${item}\n`;
    });
  } else if (report.work_completed) {
    const lines = report.work_completed.split('\n').filter(Boolean);
    if (lines.length > 1) {
      lines.forEach((l: string, i: number) => {
        const cleaned = l.replace(/^\d+[\.\)]\s*/, '');
        text += `${i + 1}. ${cleaned}\n`;
      });
    } else {
      text += `1. ${report.work_completed}\n`;
    }
  }
  text += `\n`;

  text += `- JUMLAH KARYAWAN STAFF DAN PEKERJA HARIAN ${contractor} :\n`;
  
  let staffTotal = report.staff_total;
  const s = report.staff_breakdown;

  if (Array.isArray(s) && s.length > 0) {
    (s as WorkerCategoryItem[]).forEach((item: WorkerCategoryItem, idx: number) => {
      const name = item.name || `Staff ${idx + 1}`;
      const count = Number(item.count) || 0;
      const unit = item.unit || (name.toLowerCase().includes('eng') ? 'org' : 'orang');
      text += `${idx + 1}. ${name} : ${count} ${unit}\n`;
    });
    if (!staffTotal) {
      staffTotal = (s as WorkerCategoryItem[]).reduce((acc: number, curr: WorkerCategoryItem) => acc + (Number(curr.count) || 0), 0);
    }
  } else {
    const staffMap = (s as Record<string, number> | undefined) || {
      pm: 1,
      sm: 1,
      eng: 1,
      hse: 2,
      qs: 1,
      admin: 1,
      drafter: 1,
      spv: 2,
      survey: 1,
      ass_survey: 2,
      logistics: 2,
      mekanik: 1,
      security: 1,
    };

    const staffLabels: [string, string][] = [
      ['PM', 'pm'],
      ['SM', 'sm'],
      ['Eng', 'eng'],
      ['HSE', 'hse'],
      ['QS', 'qs'],
      ['Admin', 'admin'],
      ['Drafter', 'drafter'],
      ['Spv', 'spv'],
      ['Survey', 'survey'],
      ['Ass Survey', 'ass_survey'],
      ['Logistics', 'logistics'],
      ['Mekanik', 'mekanik'],
      ['Security', 'security'],
    ];

    staffLabels.forEach(([label, key], idx) => {
      const count = (staffMap as Record<string, number>)[key];
      if (count !== undefined && count !== null) {
        const unit = key === 'eng' ? 'org' : 'orang';
        text += `${idx + 1}. ${label} : ${count} ${unit}\n`;
      }
    });

    if (!staffTotal) {
      staffTotal = Object.values(staffMap).reduce((a: number, b: unknown) => a + (Number(b) || 0), 0) || 17;
    }
  }

  text += `\n*Jumlah staff BBS : ${staffTotal || 17} orang\n`;
  text += `***Jumlah Manpower & Alat Berat :\n\n`;

  let manpowerTotal = report.manpower_total;
  const m = report.manpower_breakdown;

  if (Array.isArray(m) && m.length > 0) {
    (m as WorkerCategoryItem[]).forEach((item: WorkerCategoryItem, idx: number) => {
      const name = item.name || `Manpower ${idx + 1}`;
      const count = Number(item.count) || 0;
      const unit = item.unit || 'orang';
      text += `${idx + 1}. ${name} : ${count} ${unit}\n`;
    });
    if (!manpowerTotal) {
      manpowerTotal = (m as WorkerCategoryItem[]).reduce((acc: number, curr: WorkerCategoryItem) => acc + (Number(curr.count) || 0), 0);
    }
  } else {
    const manpowerMap = (m as Record<string, number> | undefined) || {
      pekerja_sipil: 22,
      k3: 1,
      operator_excavator: 1,
      operator_crane: 1,
    };

    const manpowerLabels: [string, string][] = [
      ['Pekerja Sipil', 'pekerja_sipil'],
      ['K3', 'k3'],
      ['Operator Excavator', 'operator_excavator'],
      ['Operator Mobil Cran', 'operator_crane'],
    ];

    manpowerLabels.forEach(([label, key], idx) => {
      const count = (manpowerMap as Record<string, number>)[key];
      if (count !== undefined && count !== null) {
        text += `${idx + 1}. ${label} : ${count} orang\n`;
      }
    });

    if (!manpowerTotal) {
      manpowerTotal = Object.values(manpowerMap).reduce((a: number, b: unknown) => a + (Number(b) || 0), 0) || 25;
    }
  }

  const grandTotal = report.total_workers || ((Number(staffTotal) || 0) + (Number(manpowerTotal) || 0));

  text += `\nTotal Manpower : ${manpowerTotal || 25} orang\n\n`;
  text += `Total karyawan staff dan pekerja harian = ${grandTotal} orang\n\n`;

  text += `--Kondisi Cuaca \n`;
  if (
    report.weather_timeline &&
    Array.isArray(report.weather_timeline) &&
    report.weather_timeline.length > 0
  ) {
    (report.weather_timeline as (WeatherTimelineItem & { timeRange?: string })[]).forEach((item, idx: number) => {
      const timeStr = (item.time_range || item.timeRange || '').trim();
      const prefix = timeStr.toLowerCase().startsWith('jam') ? '' : 'Jam ';
      text += `${idx + 1}. ${prefix}${timeStr} = ${item.condition}\n`;
    });
  } else {
    text += `1. Jam 08.00 s/d 15.30 = Cerah\n2. Jam 15.30 s/d 17.00 = Hujan\n`;
  }

  if (report.work_planned_tomorrow && report.work_planned_tomorrow.trim()) {
    text += `\n--Rencana Pekerjaan Besok :\n${report.work_planned_tomorrow.trim()}\n`;
  }

  if (report.obstacles && report.obstacles.trim()) {
    text += `\n--Kendala Lapangan :\n${report.obstacles.trim()}\n`;
  }

  const photosList =
    Array.isArray(report.photos) && report.photos.length > 0
      ? report.photos
      : Array.isArray(report.documentation_photos) && report.documentation_photos.length > 0
      ? report.documentation_photos
      : [];

  if (photosList.length > 0) {
    text += `\n--Dokumentasi Progres Lapangan (${photosList.length} Foto) :\n`;
    (photosList as (ReportPhotoItem | { caption?: string })[]).forEach((p, idx: number) => {
      const captionText = 'caption' in p && p.caption ? `: ${p.caption}` : '';
      text += `${idx + 1}. Foto ${idx + 1}${captionText}\n`;
    });
  }

  return text;
}
