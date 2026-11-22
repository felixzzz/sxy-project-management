'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { DEFAULT_SITE, MOCK_USERS, MOCK_DAILY_REPORTS } from '@/lib/mock-data';
import {
  AttendanceRecord,
  UserProfile,
  ProjectSite,
  UserRole,
  DailySiteReport,
  WeatherCondition,
} from '@/types/attendance';
import {
  formatTimeID,
  formatDateID,
  generateWhatsAppReportText,
} from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase/client';

import {
  LayoutDashboard,
  ClipboardList,
  Users,
  MapPin,
  Clock,
  ShieldCheck,
  Megaphone,
  Loader2,
  ExternalLink,
  LogOut,
  UserPlus,
  RefreshCw,
  FileBarChart,
  FileText,
  CheckCircle2,
  X,
} from 'lucide-react';

// Modular Admin Subcomponents
import { AdminOverviewTab } from '@/components/admin/tabs/AdminOverviewTab';
import { AdminAttendanceTab } from '@/components/admin/tabs/AdminAttendanceTab';
import { AdminSiteReportsTab } from '@/components/admin/tabs/AdminSiteReportsTab';
import {
  AdminReportsTab,
  MONTH_NAMES,
  formatDuration,
} from '@/components/admin/tabs/AdminReportsTab';
import { AdminStaffTab } from '@/components/admin/tabs/AdminStaffTab';
import {
  AdminSiteSettingsTab,
  AdminWorkHoursTab,
  AdminSecurityTab,
  AdminAnnouncementsTab,
  SiteFormData,
} from '@/components/admin/tabs/AdminSettingsTabs';
import {
  PhotoLightboxModal,
  SelectedPhotoData,
} from '@/components/admin/modals/PhotoLightboxModal';
import { ReportDetailModal } from '@/components/admin/modals/ReportDetailModal';
import { EditReportModal } from '@/components/admin/modals/EditReportModal';
import { StaffModal } from '@/components/admin/modals/StaffModal';

type AdminTab =
  | 'overview'
  | 'attendance'
  | 'site_reports'
  | 'reports'
  | 'staff'
  | 'site'
  | 'workhours'
  | 'security'
  | 'announcements';

function AdminDashboardInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, logout, isLoading: isAuthLoading } = useAuth();

  // Tab State
  const tabParam = searchParams.get('tab') as AdminTab | null;
  const activeTab: AdminTab = tabParam || 'overview';
  const setActiveTab = (tab: AdminTab) => {
    router.replace(`/admin?tab=${tab}`, { scroll: false });
  };

  // Core Data State
  const [attendances, setAttendances] = useState<AttendanceRecord[]>([]);
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [site, setSite] = useState<ProjectSite>(DEFAULT_SITE);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveNotification, setSaveNotification] = useState<string | null>(null);

  // Filter & Search State
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'present' | 'late'>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7days'>('all');
  const [selectedPhoto, setSelectedPhoto] = useState<SelectedPhotoData | string | null>(null);

  // Reports Module State
  const [reportSubTab, setReportSubTab] = useState<'daily' | 'monthly' | 'staff'>('daily');
  const [reportDate, setReportDate] = useState<string>('');
  const [reportMonth, setReportMonth] = useState<number>(0);
  const [reportYear, setReportYear] = useState<number>(2026);
  const [reportStaffId, setReportStaffId] = useState<string>('');
  const [todayStr, setTodayStr] = useState<string>('');
  const [currentPrintDate, setCurrentPrintDate] = useState<string>('');

  useEffect(() => {
    const timer = setTimeout(() => {
      const today = new Date();
      const y = today.getFullYear();
      const m = String(today.getMonth() + 1).padStart(2, '0');
      const d = String(today.getDate()).padStart(2, '0');
      const formatted = `${y}-${m}-${d}`;
      setReportDate(formatted);
      setReportMonth(today.getMonth());
      setReportYear(today.getFullYear());
      setTodayStr(formatted);
      setCurrentPrintDate(formatDateID(today.toISOString()));
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  // Site Diary / Laporan Harian Proyek State
  const [dailyReports, setDailyReports] = useState<DailySiteReport[]>([]);
  const [selectedReportDetail, setSelectedReportDetail] = useState<DailySiteReport | null>(null);
  const [selectedReportPhotoIndex, setSelectedReportPhotoIndex] = useState<number>(0);
  const [reportZoneFilter, setReportZoneFilter] = useState<string>('all');
  const [siteReportSearchQuery, setSiteReportSearchQuery] = useState<string>('');
  const [siteReportDateFilter, setSiteReportDateFilter] = useState<'all' | 'today'>('all');

  // Staff Modal States
  const [showAddStaffModal, setShowAddStaffModal] = useState<boolean>(false);
  const [editingStaff, setEditingStaff] = useState<UserProfile | null>(null);
  const [deletingStaff, setDeletingStaff] = useState<UserProfile | null>(null);

  // Report Edit & Delete Modal States
  const [editingReport, setEditingReport] = useState<DailySiteReport | null>(null);
  const [deletingReport, setDeletingReport] = useState<DailySiteReport | null>(null);

  // Settings State (Site & Operasional)
  const [siteForm, setSiteForm] = useState<SiteFormData>({
    name: DEFAULT_SITE.name,
    address: DEFAULT_SITE.address || '',
    latitude: DEFAULT_SITE.latitude,
    longitude: DEFAULT_SITE.longitude,
    radius_meters: DEFAULT_SITE.radius_meters,
    work_start_time: DEFAULT_SITE.work_start_time || '08:00',
    work_end_time: DEFAULT_SITE.work_end_time || '17:00',
    late_tolerance_minutes: DEFAULT_SITE.late_tolerance_minutes || 15,
    work_days: DEFAULT_SITE.work_days || ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'],
    require_selfie: DEFAULT_SITE.require_selfie ?? true,
    max_gps_accuracy: DEFAULT_SITE.max_gps_accuracy || 50,
    allow_overtime: DEFAULT_SITE.allow_overtime ?? true,
    emergency_contact: DEFAULT_SITE.emergency_contact || '0811-9876-5432 (Hendra Wijaya - Project Director)',
    announcement: DEFAULT_SITE.announcement || 'Wajib mengenakan rompi keselamatan dan helm proyek di seluruh zona pembangunan struktur Sekolah Guang Ming.',
  });

  // Current Live Clock
  const [currentClock, setCurrentClock] = useState<string>('');
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentClock(now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  // Auth Protection
  useEffect(() => {
    if (!isAuthLoading) {
      if (!user) {
        router.push('/login');
      } else if (user.role !== 'admin') {
        router.push('/');
      }
    }
  }, [user, isAuthLoading, router]);

  // Load Data
  const loadDashboardData = async () => {
    if (!user || user.role !== 'admin') return;
    setIsLoading(true);

    try {
      const supabase = createClient();
      if (!supabase) {
        setProfiles(MOCK_USERS);
        setIsLoading(false);
        return;
      }

      // 1. Ambil Profiles
      const { data: profilesData } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
      if (profilesData && profilesData.length > 0) {
        setProfiles(profilesData);
      } else {
        setProfiles(MOCK_USERS);
      }

      // 2. Ambil Site
      const { data: siteData } = await supabase.from('project_sites').select('*').eq('id', DEFAULT_SITE.id).maybeSingle();
      if (siteData) {
        setSite({ ...DEFAULT_SITE, ...siteData });
        setSiteForm((prev) => ({
          ...prev,
          name: siteData.name || prev.name,
          address: siteData.address || prev.address,
          latitude: siteData.latitude || prev.latitude,
          longitude: siteData.longitude || prev.longitude,
          radius_meters: siteData.radius_meters || prev.radius_meters,
          work_start_time: siteData.work_start_time || prev.work_start_time,
          work_end_time: siteData.work_end_time || prev.work_end_time,
          late_tolerance_minutes: siteData.late_tolerance_minutes || prev.late_tolerance_minutes,
          work_days: siteData.work_days || prev.work_days,
          require_selfie: siteData.require_selfie ?? prev.require_selfie,
          max_gps_accuracy: siteData.max_gps_accuracy || prev.max_gps_accuracy,
          allow_overtime: siteData.allow_overtime ?? prev.allow_overtime,
          emergency_contact: siteData.emergency_contact || prev.emergency_contact,
          announcement: siteData.announcement || prev.announcement,
        }));
      }

      // 3. Ambil Attendances
      const { data: attendancesData } = await supabase.from('attendances').select('*').order('check_in_time', { ascending: false });
      if (attendancesData) {
        const enriched = attendancesData.map((att: AttendanceRecord) => {
          const matchedUser = (profilesData || MOCK_USERS).find((p) => p.id === att.user_id);
          return {
            ...att,
            user: matchedUser || {
              full_name: 'Staff Lapangan',
              job_position: 'Pekerja Proyek',
            },
          };
        });
        setAttendances(enriched);
      }

      // 4. Ambil Laporan Harian Proyek (Site Diary)
      try {
        const reportsRes = await fetch('/api/reports');
        const reportsJson = await reportsRes.json();
        if (reportsJson.data && Array.isArray(reportsJson.data)) {
          setDailyReports(reportsJson.data);
        } else {
          setDailyReports(MOCK_DAILY_REPORTS);
        }
      } catch {
        setDailyReports(MOCK_DAILY_REPORTS);
      }
    } catch (err) {
      console.warn('Error loading dashboard data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let isCancelled = false;
    async function initAdminData() {
      if (!user || user.role !== 'admin') return;
      try {
        const supabase = createClient();
        if (!supabase) {
          if (!isCancelled) {
            setProfiles(MOCK_USERS);
            setIsLoading(false);
          }
          return;
        }

        // 1. Ambil Profiles
        const { data: profilesData } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
        if (isCancelled) return;
        if (profilesData && profilesData.length > 0) {
          setProfiles(profilesData);
        } else {
          setProfiles(MOCK_USERS);
        }

        // 2. Ambil Site
        const { data: siteData } = await supabase.from('project_sites').select('*').eq('is_active', true).order('created_at', { ascending: false }).limit(1).maybeSingle();
        if (isCancelled) return;
        if (siteData) {
          setSite(siteData);
          setSiteForm((prev) => ({
            ...prev,
            name: siteData.name || prev.name,
            address: siteData.address || prev.address,
            latitude: siteData.latitude || prev.latitude,
            longitude: siteData.longitude || prev.longitude,
            radius_meters: siteData.radius_meters || prev.radius_meters,
            work_start_time: siteData.work_start_time || prev.work_start_time,
            work_end_time: siteData.work_end_time || prev.work_end_time,
            late_tolerance_minutes: siteData.late_tolerance_minutes || prev.late_tolerance_minutes,
            work_days: siteData.work_days || prev.work_days,
            require_selfie: siteData.require_selfie ?? prev.require_selfie,
            max_gps_accuracy: siteData.max_gps_accuracy || prev.max_gps_accuracy,
            allow_overtime: siteData.allow_overtime ?? prev.allow_overtime,
            emergency_contact: siteData.emergency_contact || prev.emergency_contact,
            announcement: siteData.announcement || prev.announcement,
          }));
        }

        // 3. Ambil Attendances
        const { data: attendancesData } = await supabase.from('attendances').select('*').order('check_in_time', { ascending: false });
        if (isCancelled) return;
        if (attendancesData) {
          const enriched = attendancesData.map((att: AttendanceRecord) => {
            const matchedUser = (profilesData || MOCK_USERS).find((p) => p.id === att.user_id);
            return {
              ...att,
              user: matchedUser || {
                full_name: 'Staff Lapangan',
                job_position: 'Pekerja Proyek',
              },
            };
          });
          setAttendances(enriched);
        }

        // 4. Ambil Laporan Harian Proyek (Site Diary)
        try {
          const reportsRes = await fetch('/api/reports');
          const reportsJson = await reportsRes.json();
          if (isCancelled) return;
          if (reportsJson.data && Array.isArray(reportsJson.data)) {
            setDailyReports(reportsJson.data);
          } else {
            setDailyReports(MOCK_DAILY_REPORTS);
          }
        } catch {
          if (!isCancelled) setDailyReports(MOCK_DAILY_REPORTS);
        }
      } catch (err) {
        console.warn('Error loading dashboard data:', err);
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }
    void initAdminData();
    return () => {
      isCancelled = true;
    };
  }, [user]);

  // Save Settings Helper
  const handleSaveSettings = async (sectionName: string, payload: Partial<SiteFormData>) => {
    setIsSaving(true);
    setSaveNotification(null);

    const merged = { ...siteForm, ...payload };
    setSiteForm(merged);

    try {
      const supabase = createClient();
      if (supabase) {
        await supabase.from('project_sites').upsert({
          id: DEFAULT_SITE.id,
          ...merged,
          is_active: true,
          updated_at: new Date().toISOString(),
        });
      }

      setSite((prev) => ({ ...prev, ...merged }));
      setSaveNotification(`Pengaturan ${sectionName} berhasil disimpan ke sistem Yayasan Guang Ji!`);
      setTimeout(() => setSaveNotification(null), 4000);
    } catch (err) {
      console.warn('Gagal menyimpan ke Supabase, menyimpan lokal:', err);
      setSite((prev) => ({ ...prev, ...merged }));
      setSaveNotification(`Pengaturan ${sectionName} tersimpan (Mode Sinkronisasi Lokal).`);
      setTimeout(() => setSaveNotification(null), 4000);
    } finally {
      setIsSaving(false);
    }
  };

  // Staff CRUD Handlers
  const handleCreateStaff = async (data: {
    fullName: string;
    role: UserRole;
    job: string;
    email: string;
    password: string;
    phone: string;
  }) => {
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: data.email,
        password: data.password,
        fullName: data.fullName,
        role: data.role,
        jobPosition: data.job,
        phoneNumber: data.phone,
      }),
    });

    const resData = await res.json();
    if (!res.ok) throw new Error(resData.error || 'Gagal menambahkan staf');

    setShowAddStaffModal(false);
    await loadDashboardData();
    setSaveNotification(`Staff ${data.fullName} berhasil didaftarkan ke proyek.`);
    setTimeout(() => setSaveNotification(null), 4000);
  };

  const handleUpdateStaff = async (data: {
    fullName: string;
    role: UserRole;
    job: string;
    phone: string;
    password?: string;
    isActive: boolean;
  }) => {
    if (!editingStaff) return;

    if (data.password && data.password.trim().length > 0 && data.password.trim().length < 6) {
      throw new Error('Password baru minimal 6 karakter.');
    }

    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: editingStaff.id,
        userId: editingStaff.id,
        fullName: data.fullName,
        role: data.role,
        jobPosition: data.job,
        phoneNumber: data.phone,
        isActive: data.isActive,
        password: data.password?.trim() ? data.password.trim() : undefined,
      }),
    });

    const resData = await res.json();
    if (!res.ok) throw new Error(resData.error || 'Gagal memperbarui staf');

    if (resData.user) {
      setProfiles((prev) =>
        prev.map((p) => (p.id === editingStaff.id ? { ...p, ...resData.user } : p))
      );
    }
    setEditingStaff(null);
    await loadDashboardData();
    setSaveNotification(`Data staf berhasil diperbarui.`);
    setTimeout(() => setSaveNotification(null), 4000);
  };

  const handleToggleStaffActive = async (targetUser: UserProfile) => {
    try {
      const updatedStatus = targetUser.is_active === false ? true : false;
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: targetUser.id,
          userId: targetUser.id,
          isActive: updatedStatus,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Gagal mengubah status');
      }

      setProfiles((prev) =>
        prev.map((p) => (p.id === targetUser.id ? { ...p, is_active: updatedStatus } : p))
      );
      setSaveNotification(`Status ${targetUser.full_name} diubah menjadi ${updatedStatus ? 'AKTIF' : 'NONAKTIF'}.`);
      setTimeout(() => setSaveNotification(null), 3000);
    } catch (err) {
      console.error(err);
      setSaveNotification(err instanceof Error ? err.message : 'Gagal mengubah status staf');
      setTimeout(() => setSaveNotification(null), 4000);
    }
  };

  const handleDeleteStaff = async (staff: UserProfile) => {
    const res = await fetch(`/api/admin/users?id=${encodeURIComponent(staff.id)}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: staff.id, userId: staff.id }),
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Gagal menghapus user');
    }

    const deletedName = staff.full_name;
    setProfiles((prev) => prev.filter((p) => p.id !== staff.id));
    setDeletingStaff(null);
    setSaveNotification(`Akun ${deletedName} berhasil dihapus dari sistem.`);
    setTimeout(() => setSaveNotification(null), 3000);
  };

  // Report CRUD Handlers
  const handleUpdateReport = async (data: {
    reportDate: string;
    workDayName: string;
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
        adminUserId: user.id,
        reportDate: data.reportDate,
        workDayName: data.workDayName,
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
    setDailyReports((prev) =>
      prev.map((r) => (r.id === editingReport.id ? { ...r, ...updated } : r))
    );
    if (selectedReportDetail && selectedReportDetail.id === editingReport.id) {
      setSelectedReportDetail((prev) => (prev ? { ...prev, ...updated } : null));
    }

    setEditingReport(null);
    setSaveNotification(`Laporan untuk tanggal ${data.reportDate} berhasil diperbarui.`);
    setTimeout(() => setSaveNotification(null), 4000);
  };

  const handleDeleteReport = async (report: DailySiteReport) => {
    if (!user) return;
    const res = await fetch(
      `/api/reports?id=${encodeURIComponent(report.id)}&adminUserId=${encodeURIComponent(user.id)}`,
      { method: 'DELETE' }
    );
    const resJson = await res.json();
    if (!res.ok) throw new Error(resJson.error || 'Gagal menghapus laporan.');

    setDailyReports((prev) => prev.filter((r) => r.id !== report.id));
    if (selectedReportDetail && selectedReportDetail.id === report.id) {
      setSelectedReportDetail(null);
    }
    setDeletingReport(null);
    setSaveNotification('Laporan proyek berhasil dihapus.');
    setTimeout(() => setSaveNotification(null), 3000);
  };

  // Filter Attendances
  const filteredRecords = useMemo(() => {
    return attendances.filter((item) => {
      const name = item.user?.full_name?.toLowerCase() || '';
      const pos = item.user?.job_position?.toLowerCase() || '';
      const notes = item.notes?.toLowerCase() || '';
      const q = searchQuery.toLowerCase();
      const matchQuery = name.includes(q) || pos.includes(q) || notes.includes(q);

      if (!matchQuery) return false;

      // Status filter
      if (statusFilter === 'present' && item.status !== 'present') return false;
      if (statusFilter === 'late' && item.status !== 'late') return false;

      // Date filter
      if (dateFilter !== 'all') {
        if (dateFilter === 'today') {
          if (!todayStr || !item.check_in_time.startsWith(todayStr)) return false;
        } else if (dateFilter === '7days') {
          const itemTime = new Date(item.check_in_time).getTime();
          const nowMs = todayStr ? new Date(`${todayStr}T23:59:59`).getTime() : 0;
          if (nowMs && nowMs - itemTime > 7 * 86400000) return false;
        }
      }

      return true;
    });
  }, [attendances, searchQuery, statusFilter, dateFilter, todayStr]);

  // Helper CSV Downloader
  const downloadCsv = (filename: string, headers: string[], rows: (string | number)[][]) => {
    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export CSV Log Absensi
  const handleExportCSV = () => {
    const headers = [
      'ID Absen',
      'Nama Staff',
      'Jabatan',
      'Tanggal',
      'Jam Masuk (WIB)',
      'Jarak Masuk (meter)',
      'Foto Masuk (URL)',
      'Jam Pulang (WIB)',
      'Foto Pulang (URL)',
      'Status',
      'Catatan',
    ];

    const rows = filteredRecords.map((item) => [
      item.id,
      item.user?.full_name || '-',
      item.user?.job_position || '-',
      formatDateID(item.check_in_time),
      formatTimeID(item.check_in_time),
      Math.round(item.check_in_distance_meters),
      `"${item.check_in_photo_url || '-'}"`,
      item.check_out_time ? formatTimeID(item.check_out_time) : '-',
      `"${item.check_out_photo_url || '-'}"`,
      item.status === 'present' ? 'Tepat Waktu' : item.status === 'late' ? 'Terlambat' : item.status,
      `"${item.notes || '-'}"`,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `Rekap_Absensi_Guang_Ming_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Metrics Calculations
  const metrics = useMemo(() => {
    const total = profiles.length;
    const activeStaff = profiles.filter((p) => p.is_active !== false).length;

    const todayList = todayStr
      ? attendances.filter((a) => a.check_in_time.startsWith(todayStr))
      : [];
    const presentToday = todayList.length;
    const lateToday = todayList.filter((a) => a.status === 'late').length;
    const onTimeToday = todayList.filter((a) => a.status === 'present').length;
    const attendanceRate = total > 0 ? Math.round((presentToday / total) * 100) : 0;

    const avgDist =
      attendances.length > 0
        ? Math.round(
            attendances.reduce((acc, curr) => acc + curr.check_in_distance_meters, 0) /
              attendances.length
          )
        : 0;

    return {
      total,
      activeStaff,
      presentToday,
      lateToday,
      onTimeToday,
      attendanceRate,
      avgDist,
    };
  }, [profiles, attendances, todayStr]);

  // 1. Calculations - Daily Report
  const dailyAttendanceMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    attendances.forEach((att) => {
      const attDate = new Date(att.check_in_time);
      const localDateStr = `${attDate.getFullYear()}-${String(attDate.getMonth() + 1).padStart(2, '0')}-${String(attDate.getDate()).padStart(2, '0')}`;
      if (localDateStr === reportDate) {
        if (!map.has(att.user_id)) {
          map.set(att.user_id, att);
        }
      }
    });
    return map;
  }, [attendances, reportDate]);

  const dailyStaffRows = useMemo(() => {
    return profiles.map((p) => {
      const att = dailyAttendanceMap.get(p.id);
      return {
        profile: p,
        attendance: att || undefined,
        status: (att ? att.status : 'absent') as 'present' | 'late' | 'absent',
      };
    });
  }, [profiles, dailyAttendanceMap]);

  const dailyStats = useMemo(() => {
    const total = profiles.length;
    let presentCount = 0;
    let lateCount = 0;
    let onTimeCount = 0;

    dailyStaffRows.forEach((row) => {
      if (row.attendance) {
        presentCount++;
        if (row.attendance.status === 'late') {
          lateCount++;
        } else {
          onTimeCount++;
        }
      }
    });

    const absentCount = total - presentCount;
    const rate = total > 0 ? Math.round((presentCount / total) * 100) : 0;

    return {
      total,
      presentCount,
      lateCount,
      onTimeCount,
      absentCount,
      rate,
    };
  }, [profiles, dailyStaffRows]);

  const handleExportDailyReport = () => {
    const headers = [
      'No',
      'Nama Staff',
      'Jabatan',
      'Email',
      'Tanggal',
      'Status Kehadiran',
      'Jam Masuk (WIB)',
      'Jarak Presensi (m)',
      'Foto Masuk (URL)',
      'Jam Pulang (WIB)',
      'Foto Pulang (URL)',
      'Total Durasi Kerja',
      'Catatan',
    ];
    const rows = dailyStaffRows.map((row, idx) => {
      const att = row.attendance;
      const statusText = !att
        ? 'Belum Presensi'
        : att.status === 'present'
        ? 'Tepat Waktu'
        : 'Terlambat';
      return [
        idx + 1,
        `"${row.profile.full_name}"`,
        `"${row.profile.job_position || '-'}"`,
        `"${row.profile.email || '-'}"`,
        reportDate,
        `"${statusText}"`,
        att?.check_in_time ? formatTimeID(att.check_in_time) : '-',
        att?.check_in_distance_meters ? Math.round(att.check_in_distance_meters) : '-',
        `"${att?.check_in_photo_url || '-'}"`,
        att?.check_out_time ? formatTimeID(att.check_out_time) : '-',
        `"${att?.check_out_photo_url || '-'}"`,
        att ? formatDuration(att.check_in_time, att.check_out_time) : '-',
        `"${att?.notes || '-'}"`,
      ];
    });
    downloadCsv(`Laporan_Harian_GuangJi_${reportDate}.csv`, headers, rows);
  };

  // 2. Calculations - Monthly Report
  const monthlyStaffSummary = useMemo(() => {
    return profiles.map((staff) => {
      const staffAtts = attendances.filter((att) => {
        if (att.user_id !== staff.id) return false;
        const d = new Date(att.check_in_time);
        return d.getMonth() === reportMonth && d.getFullYear() === reportYear;
      });

      const totalDays = staffAtts.length;
      const onTimeDays = staffAtts.filter((a) => a.status === 'present').length;
      const lateDays = staffAtts.filter((a) => a.status === 'late').length;

      let totalMinutes = 0;
      let checkInMinutesSum = 0;

      staffAtts.forEach((a) => {
        if (a.check_in_time && a.check_out_time) {
          const start = new Date(a.check_in_time).getTime();
          const end = new Date(a.check_out_time).getTime();
          totalMinutes += Math.max(0, Math.floor((end - start) / 60000));
        }
        const d = new Date(a.check_in_time);
        checkInMinutesSum += d.getHours() * 60 + d.getMinutes();
      });

      const avgCheckInMin = totalDays > 0 ? Math.round(checkInMinutesSum / totalDays) : null;
      const avgCheckInStr =
        avgCheckInMin !== null
          ? `${String(Math.floor(avgCheckInMin / 60)).padStart(2, '0')}:${String(avgCheckInMin % 60).padStart(2, '0')} WIB`
          : '-';

      const totalHours = Math.floor(totalMinutes / 60);
      const remainingMins = totalMinutes % 60;
      const durationStr = totalMinutes > 0 ? `${totalHours}j ${remainingMins}m` : '-';
      const attendanceRate = Math.min(100, Math.round((totalDays / 26) * 100));

      return {
        staff,
        totalDays,
        onTimeDays,
        lateDays,
        totalMinutes,
        durationStr,
        avgCheckInStr,
        attendanceRate,
        records: staffAtts,
      };
    });
  }, [profiles, attendances, reportMonth, reportYear]);

  const monthlyOverallStats = useMemo(() => {
    const totalLogs = monthlyStaffSummary.reduce((sum, item) => sum + item.totalDays, 0);
    const totalOnTime = monthlyStaffSummary.reduce((sum, item) => sum + item.onTimeDays, 0);
    const totalMinutes = monthlyStaffSummary.reduce((sum, item) => sum + item.totalMinutes, 0);
    const onTimeRate = totalLogs > 0 ? Math.round((totalOnTime / totalLogs) * 100) : 0;
    const totalHours = Math.floor(totalMinutes / 60);

    return {
      totalLogs,
      totalHours,
      onTimeRate,
      activeStaffCount: profiles.length,
    };
  }, [monthlyStaffSummary, profiles]);

  const handleExportMonthlyReport = () => {
    const monthName = MONTH_NAMES[reportMonth];
    const headers = [
      'No',
      'Nama Staff',
      'Jabatan',
      'Email',
      'Periode Bulan',
      'Tahun',
      'Total Hari Hadir',
      'Hadir Tepat Waktu',
      'Terlambat',
      'Akumulasi Jam Kerja',
      'Rata-rata Jam Masuk',
      'Persentase Kehadiran',
    ];
    const rows = monthlyStaffSummary.map((item, idx) => [
      idx + 1,
      `"${item.staff.full_name}"`,
      `"${item.staff.job_position || '-'}"`,
      `"${item.staff.email || '-'}"`,
      monthName,
      reportYear,
      item.totalDays,
      item.onTimeDays,
      item.lateDays,
      `"${item.durationStr}"`,
      `"${item.avgCheckInStr}"`,
      `"${item.attendanceRate}%"`,
    ]);
    downloadCsv(`Rekap_Bulanan_GuangJi_${monthName}_${reportYear}.csv`, headers, rows);
  };

  // 3. Calculations - Per Staff Report
  const selectedStaffProfile = useMemo(() => {
    return profiles.find((p) => p.id === reportStaffId) || profiles[0] || null;
  }, [profiles, reportStaffId]);

  const selectedStaffRecords = useMemo(() => {
    if (!selectedStaffProfile) return [];
    return attendances.filter((a) => a.user_id === selectedStaffProfile.id);
  }, [attendances, selectedStaffProfile]);

  const staffStats = useMemo(() => {
    const total = selectedStaffRecords.length;
    const onTime = selectedStaffRecords.filter((a) => a.status === 'present').length;
    const late = selectedStaffRecords.filter((a) => a.status === 'late').length;

    let totalMinutes = 0;
    selectedStaffRecords.forEach((a) => {
      if (a.check_in_time && a.check_out_time) {
        const start = new Date(a.check_in_time).getTime();
        const end = new Date(a.check_out_time).getTime();
        totalMinutes += Math.max(0, Math.floor((end - start) / 60000));
      }
    });

    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    const punctualRate = total > 0 ? Math.round((onTime / total) * 100) : 0;

    return {
      total,
      onTime,
      late,
      totalDurationStr: `${hours} jam ${mins} menit`,
      punctualRate,
    };
  }, [selectedStaffRecords]);

  const handleExportStaffReport = () => {
    if (!selectedStaffProfile) return;
    const headers = [
      'No',
      'Nama Staff',
      'Jabatan',
      'Tanggal',
      'Jam Masuk (WIB)',
      'Jarak GPS (m)',
      'Foto Masuk (URL)',
      'Jam Pulang (WIB)',
      'Foto Pulang (URL)',
      'Durasi Kerja',
      'Status Kehadiran',
      'Catatan',
    ];
    const rows = selectedStaffRecords.map((att, idx) => {
      const statusText = att.status === 'present' ? 'Tepat Waktu' : 'Terlambat';
      return [
        idx + 1,
        `"${selectedStaffProfile.full_name}"`,
        `"${selectedStaffProfile.job_position || '-'}"`,
        formatDateID(att.check_in_time),
        formatTimeID(att.check_in_time),
        Math.round(att.check_in_distance_meters),
        `"${att.check_in_photo_url || '-'}"`,
        att.check_out_time ? formatTimeID(att.check_out_time) : '-',
        `"${att.check_out_photo_url || '-'}"`,
        formatDuration(att.check_in_time, att.check_out_time),
        `"${statusText}"`,
        `"${att.notes || '-'}"`,
      ];
    });
    const safeName = selectedStaffProfile.full_name.replace(/[^a-zA-Z0-9]/g, '_');
    downloadCsv(`Rekap_Staff_${safeName}_${reportYear}.csv`, headers, rows);
  };

  const handlePrint = () => {
    window.print();
  };

  // Site Diary Filtering & Correlation Calculations
  const reportsToday = useMemo(() => {
    return dailyReports.filter(
      (r) => r.report_date === todayStr || (r.created_at && r.created_at.startsWith(todayStr))
    );
  }, [dailyReports, todayStr]);

  const totalHeadcountToday = useMemo(() => {
    return reportsToday.reduce((sum, r) => sum + (r.worker_headcount || 0), 0);
  }, [reportsToday]);

  const latestWeatherCondition: WeatherCondition = useMemo(() => {
    if (reportsToday.length > 0) return reportsToday[0].weather_condition;
    if (dailyReports.length > 0) return dailyReports[0].weather_condition;
    return 'sunny';
  }, [reportsToday, dailyReports]);

  const availableZones = useMemo(() => {
    const set = new Set<string>();
    dailyReports.forEach((r) => {
      if (r.zone_name) set.add(r.zone_name);
    });
    return Array.from(set);
  }, [dailyReports]);

  const filteredSiteReports = useMemo(() => {
    return dailyReports.filter((rep) => {
      if (siteReportDateFilter === 'today') {
        const isToday =
          rep.report_date === todayStr || (rep.created_at && rep.created_at.startsWith(todayStr));
        if (!isToday) return false;
      }
      if (reportZoneFilter !== 'all' && rep.zone_name !== reportZoneFilter) {
        return false;
      }
      if (siteReportSearchQuery.trim()) {
        const q = siteReportSearchQuery.toLowerCase();
        const reporterName = rep.reporter?.full_name?.toLowerCase() || '';
        const zoneName = rep.zone_name?.toLowerCase() || '';
        const workComp = rep.work_completed?.toLowerCase() || '';
        const obst = rep.obstacles?.toLowerCase() || '';
        if (
          !reporterName.includes(q) &&
          !zoneName.includes(q) &&
          !workComp.includes(q) &&
          !obst.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [dailyReports, siteReportDateFilter, reportZoneFilter, siteReportSearchQuery, todayStr]);

  const handleExportSiteReportsCsv = () => {
    const headers = [
      'No',
      'Tanggal Laporan',
      'Waktu Kirim (WIB)',
      'Nama Pengawas / Mandor',
      'Jabatan',
      'Zona Proyek',
      'Kondisi Cuaca',
      'Jumlah Tukang (Headcount)',
      'Pekerjaan Selesai',
      'Rencana Pekerjaan Besok',
      'Kendala Lapangan',
      'Koordinat GPS',
      'URL Foto Bukti',
    ];
    const rows = filteredSiteReports.map((rep, idx) => [
      idx + 1,
      rep.report_date,
      formatTimeID(rep.created_at),
      `"${rep.reporter?.full_name || '-'}"`,
      `"${rep.reporter?.job_position || '-'}"`,
      `"${rep.zone_name}"`,
      `"${rep.weather_condition}"`,
      rep.worker_headcount || 0,
      `"${rep.work_completed.replace(/"/g, '""')}"`,
      `"${(rep.work_planned_tomorrow || '-').replace(/"/g, '""')}"`,
      `"${(rep.obstacles || '-').replace(/"/g, '""')}"`,
      `"${rep.latitude}, ${rep.longitude}"`,
      `"${rep.photo_url}"`,
    ]);
    downloadCsv(`Site_Diary_GuangJi_${todayStr}.csv`, headers, rows);
  };

  if (isAuthLoading || !user) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
        <p className="text-xs text-slate-400">Memeriksa hak akses administrator...</p>
      </div>
    );
  }

  // Navigation Items
  const navItems = [
    { id: 'overview' as AdminTab, label: 'Dashboard Utama', icon: LayoutDashboard, badge: 'Live' },
    { id: 'attendance' as AdminTab, label: 'Log Presensi', icon: ClipboardList, count: attendances.length },
    { id: 'site_reports' as AdminTab, label: 'Laporan Proyek (Site Diary)', icon: FileText, count: dailyReports.length, badge: 'Baru' },
    { id: 'reports' as AdminTab, label: 'Rekap Presensi & Jam Kerja', icon: FileBarChart },
    { id: 'staff' as AdminTab, label: 'Kelola Tim & Staff', icon: Users, count: profiles.length },
    { id: 'site' as AdminTab, label: 'Lokasi Site & Geofence', icon: MapPin },
    { id: 'workhours' as AdminTab, label: 'Jam Kerja & Shift', icon: Clock },
    { id: 'security' as AdminTab, label: 'Keamanan Presensi', icon: ShieldCheck },
    { id: 'announcements' as AdminTab, label: 'Pengumuman Proyek', icon: Megaphone },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col lg:flex-row antialiased selection:bg-amber-500 selection:text-slate-950">
      {/* Toast Notification Banner */}
      {saveNotification && (
        <div className="fixed top-4 right-4 z-50 max-w-md px-4 py-3 bg-gradient-to-r from-emerald-600 to-emerald-700 text-white text-xs font-semibold rounded-2xl shadow-2xl flex items-center gap-2.5 border border-emerald-400/40 animate-in fade-in slide-in-from-top-4 duration-300">
          <CheckCircle2 className="w-5 h-5 shrink-0 text-white" />
          <span className="flex-1">{saveNotification}</span>
          <button
            onClick={() => setSaveNotification(null)}
            className="p-1 hover:bg-emerald-800 rounded-lg text-emerald-200 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ============================================================ */}
      {/* SIDEBAR DESKTOP */}
      {/* ============================================================ */}
      <aside className="hidden lg:flex lg:w-72 xl:w-80 flex-col shrink-0 border-r border-amber-500/15 bg-slate-900/90 backdrop-blur-xl sticky top-0 h-screen overflow-y-auto">
        <div className="p-5 border-b border-amber-500/15">
          <div className="flex items-center gap-3">
            <div className="relative w-11 h-11 rounded-full p-0.5 bg-gradient-to-tr from-amber-500 via-amber-300 to-emerald-600 shadow-md shadow-amber-500/20 shrink-0">
              <div className="w-full h-full rounded-full bg-white dark:bg-slate-950 p-0.5 flex items-center justify-center overflow-hidden">
                <Image
                  src="/logo.png"
                  alt="Logo Yayasan Guang Ji"
                  width={44}
                  height={44}
                  priority
                  className="w-full h-full object-contain"
                />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-500">
                  Yayasan Guang Ji
                </span>
              </div>
              <h1 className="text-sm font-extrabold text-white tracking-tight leading-tight">
                Portal Admin Proyek
              </h1>
              <p className="text-[10px] text-slate-400 font-medium">
                Sekolah Guang Ming Pusat
              </p>
            </div>
          </div>

          <div className="mt-3.5 px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-between text-[11px]">
            <span className="text-slate-400 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Sistem Lapangan
            </span>
            <span className="font-mono font-bold text-amber-400 tabular-nums">
              {currentClock || '--:--:--'} WIB
            </span>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 p-3.5 space-y-1">
          <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Navigasi Utama
          </div>

          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  router.push(`/admin?tab=${item.id}`);
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-transparent text-amber-300 border-l-4 border-amber-500 font-bold shadow-xs'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${isActive ? 'text-amber-400 stroke-[2.5]' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </div>
                {item.badge && (
                  <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold border border-emerald-500/30">
                    {item.badge}
                  </span>
                )}
                {typeof item.count === 'number' && (
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                    isActive ? 'bg-amber-500/30 text-amber-200' : 'bg-slate-800 text-slate-400'
                  }`}>
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-amber-500/15 bg-slate-950/60 space-y-2.5">
          <Link
            href="/"
            className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors border border-slate-700"
            title="Buka Tampilan Absensi Karyawan"
          >
            <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
            <span>Mode Presensi Staff</span>
          </Link>

          <div className="flex items-center justify-between pt-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center font-bold text-xs shrink-0">
                {user.full_name?.charAt(0) || 'A'}
              </div>
              <div className="truncate">
                <div className="text-xs font-bold text-white truncate leading-tight">
                  {user.full_name}
                </div>
                <div className="text-[10px] text-amber-500 font-mono uppercase tracking-wide">
                  {user.role}
                </div>
              </div>
            </div>

            <button
              onClick={logout}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-950/30 transition-colors"
              title="Keluar / Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* ============================================================ */}
      {/* MOBILE TOP BAR */}
      {/* ============================================================ */}
      <div className="lg:hidden sticky top-0 z-40 bg-slate-900/95 backdrop-blur-md border-b border-amber-500/20">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="relative w-8 h-8 rounded-full p-0.5 bg-gradient-to-tr from-amber-500 to-emerald-600 shrink-0">
              <div className="w-full h-full rounded-full bg-white p-0.5 flex items-center justify-center overflow-hidden">
                <Image src="/logo.png" alt="Logo" width={32} height={32} className="object-contain" />
              </div>
            </div>
            <div>
              <div className="text-[9px] uppercase tracking-wider font-extrabold text-amber-500">
                Yayasan Guang Ji
              </div>
              <h2 className="text-xs font-bold text-white">Admin Dashboard</h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold flex items-center gap-1"
            >
              <span>Presensi</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
            <button
              onClick={logout}
              className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-rose-400"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Horizontal Scrollable Tabs */}
        <div className="flex items-center gap-1.5 px-3 py-2 overflow-x-auto no-scrollbar border-t border-slate-800 bg-slate-950/60">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  router.push(`/admin?tab=${item.id}`);
                }}
                className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                    : 'bg-slate-900 text-slate-400 border border-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ============================================================ */}
      {/* MAIN CONTENT AREA */}
      {/* ============================================================ */}
      <main className="flex-1 flex flex-col min-w-0 bg-slate-950 overflow-y-auto min-h-screen">
        {/* Top Header Bar for Desktop */}
        <header className="hidden lg:flex items-center justify-between px-8 py-4 border-b border-amber-500/15 bg-slate-900/60 backdrop-blur-md sticky top-0 z-30">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="text-amber-500 font-semibold">Yayasan Guang Ji</span>
              <span>/</span>
              <span className="capitalize">{activeTab}</span>
            </div>
            <h2 className="text-lg font-extrabold text-white tracking-tight mt-0.5">
              {navItems.find((n) => n.id === activeTab)?.label || 'Dashboard Proyek'}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={loadDashboardData}
              disabled={isLoading}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors cursor-pointer"
              title="Perbarui Data"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-amber-500' : ''}`} />
            </button>

            <button
              onClick={() => setShowAddStaffModal(true)}
              className="px-4 py-2 bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-extrabold rounded-xl text-xs flex items-center gap-1.5 shadow-md shadow-amber-500/20 cursor-pointer active:scale-95 transition-all"
            >
              <UserPlus className="w-4 h-4 stroke-[2.5]" />
              <span>Tambah Staff Baru</span>
            </button>
          </div>
        </header>

        {/* Content Container with Modular Tabs */}
        <div className="p-4 lg:p-8 space-y-6">
          {activeTab === 'overview' && (
            <AdminOverviewTab
              metrics={metrics}
              siteForm={siteForm}
              site={site}
              attendances={attendances}
              reportsToday={reportsToday}
              totalHeadcountToday={totalHeadcountToday}
              latestWeatherCondition={latestWeatherCondition}
              setActiveTab={setActiveTab}
              setSelectedPhoto={setSelectedPhoto}
            />
          )}

          {activeTab === 'attendance' && (
            <AdminAttendanceTab
              filteredRecords={filteredRecords}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              dateFilter={dateFilter}
              setDateFilter={setDateFilter}
              statusFilter={statusFilter}
              setStatusFilter={setStatusFilter}
              handleExportCSV={handleExportCSV}
              setSelectedPhoto={setSelectedPhoto}
              setActiveTab={setActiveTab}
            />
          )}

          {activeTab === 'site_reports' && (
            <AdminSiteReportsTab
              filteredSiteReports={filteredSiteReports}
              dailyReports={dailyReports}
              reportsToday={reportsToday}
              siteReportSearchQuery={siteReportSearchQuery}
              setSiteReportSearchQuery={setSiteReportSearchQuery}
              siteReportDateFilter={siteReportDateFilter}
              setSiteReportDateFilter={setSiteReportDateFilter}
              reportZoneFilter={reportZoneFilter}
              setReportZoneFilter={setReportZoneFilter}
              availableZones={availableZones}
              handleExportSiteReportsCsv={handleExportSiteReportsCsv}
              handlePrint={handlePrint}
              onSelectReportDetail={(rep) => {
                setSelectedReportDetail(rep);
                setSelectedReportPhotoIndex(0);
              }}
              onEditReport={(rep) => setEditingReport(rep)}
              onCopyWA={(rep) => {
                navigator.clipboard.writeText(generateWhatsAppReportText(rep));
                setSaveNotification('Format Laporan WhatsApp disalin ke clipboard!');
                setTimeout(() => setSaveNotification(null), 3000);
              }}
            />
          )}

          {activeTab === 'reports' && (
            <AdminReportsTab
              site={site}
              user={user}
              currentPrintDate={currentPrintDate}
              reportSubTab={reportSubTab}
              setReportSubTab={setReportSubTab}
              reportDate={reportDate}
              setReportDate={setReportDate}
              reportMonth={reportMonth}
              setReportMonth={setReportMonth}
              reportYear={reportYear}
              setReportYear={setReportYear}
              reportStaffId={reportStaffId}
              setReportStaffId={setReportStaffId}
              profiles={profiles}
              dailyStats={dailyStats}
              dailyStaffRows={dailyStaffRows}
              monthlyOverallStats={monthlyOverallStats}
              monthlyStaffSummary={monthlyStaffSummary}
              selectedStaffProfile={selectedStaffProfile}
              staffStats={staffStats}
              selectedStaffRecords={selectedStaffRecords}
              handlePrint={handlePrint}
              handleExportDailyReport={handleExportDailyReport}
              handleExportMonthlyReport={handleExportMonthlyReport}
              handleExportStaffReport={handleExportStaffReport}
              setSelectedPhoto={setSelectedPhoto}
            />
          )}

          {activeTab === 'staff' && (
            <AdminStaffTab
              profiles={profiles}
              onOpenAddModal={() => setShowAddStaffModal(true)}
              onEditStaff={(staff) => setEditingStaff(staff)}
              onDeleteStaff={(staff) => setDeletingStaff(staff)}
              onToggleActive={handleToggleStaffActive}
            />
          )}

          {activeTab === 'site' && (
            <AdminSiteSettingsTab
              siteForm={siteForm}
              setSiteForm={setSiteForm}
              handleSaveSettings={handleSaveSettings}
              isSaving={isSaving}
            />
          )}

          {activeTab === 'workhours' && (
            <AdminWorkHoursTab
              siteForm={siteForm}
              setSiteForm={setSiteForm}
              handleSaveSettings={handleSaveSettings}
              isSaving={isSaving}
            />
          )}

          {activeTab === 'security' && (
            <AdminSecurityTab
              siteForm={siteForm}
              setSiteForm={setSiteForm}
              handleSaveSettings={handleSaveSettings}
              isSaving={isSaving}
            />
          )}

          {activeTab === 'announcements' && (
            <AdminAnnouncementsTab
              siteForm={siteForm}
              setSiteForm={setSiteForm}
              handleSaveSettings={handleSaveSettings}
              isSaving={isSaving}
            />
          )}
        </div>
      </main>

      {/* ============================================================ */}
      {/* MODAL 1: REPORT DETAIL MODAL */}
      {/* ============================================================ */}
      <ReportDetailModal
        report={selectedReportDetail}
        photoIndex={selectedReportPhotoIndex}
        setPhotoIndex={setSelectedReportPhotoIndex}
        onClose={() => setSelectedReportDetail(null)}
        onEdit={(rep) => {
          setSelectedReportDetail(null);
          setEditingReport(rep);
        }}
        onCopyWA={(text) => {
          navigator.clipboard.writeText(text);
          setSaveNotification('Format Laporan WhatsApp disalin ke clipboard!');
          setTimeout(() => setSaveNotification(null), 3000);
        }}
      />

      {/* ============================================================ */}
      {/* MODAL 2: EDIT & DELETE REPORT MODAL */}
      {/* ============================================================ */}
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
          onConfirmDelete={handleDeleteReport}
          onSubmitEdit={handleUpdateReport}
        />
      )}

      {/* ============================================================ */}
      {/* MODAL 3: ADD / EDIT / DELETE STAFF MODAL */}
      {/* ============================================================ */}
      {(showAddStaffModal || editingStaff || deletingStaff) && (
        <StaffModal
          key={editingStaff?.id || deletingStaff?.id || (showAddStaffModal ? 'add' : 'idle')}
          showAddModal={showAddStaffModal}
          onCloseAdd={() => setShowAddStaffModal(false)}
          onSubmitAdd={handleCreateStaff}
          editingStaff={editingStaff}
          onCloseEdit={() => setEditingStaff(null)}
          onSubmitEdit={handleUpdateStaff}
          deletingStaff={deletingStaff}
          onCloseDelete={() => setDeletingStaff(null)}
          onConfirmDelete={handleDeleteStaff}
        />
      )}

      {/* ============================================================ */}
      {/* MODAL 4: PHOTO LIGHTBOX MODAL */}
      {/* ============================================================ */}
      <PhotoLightboxModal
        photo={selectedPhoto}
        onClose={() => setSelectedPhoto(null)}
      />
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
          <p className="text-xs text-slate-400">Memuat Portal Administrator Yayasan Guang Ji...</p>
        </div>
      }
    >
      <AdminDashboardInner />
    </Suspense>
  );
}
