'use client';

import React, { useState, useEffect, useMemo, useCallback, Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  DEFAULT_SITE,
  MOCK_USERS,
  MOCK_DAILY_REPORTS,
  MOCK_PAYMENT_APPLICATIONS,
  MOCK_PAYMENT_VENDORS,
} from '@/lib/mock-data';
import {
  AttendanceRecord,
  UserProfile,
  ProjectSite,
  UserRole,
  DailySiteReport,
  WeatherCondition,
} from '@/types/attendance';
import {
  DEFAULT_PAYMENT_APPROVER_NAME,
  DEFAULT_PAYMENT_APPROVER_TITLE,
  DEFAULT_SUPERIOR_NAME,
  type PaymentApplication,
  type PaymentApplicationStatus,
  type PaymentVendor,
} from '@/types/payment';
import {
  cleanApplicantDisplayName,
  generatePaymentWhatsAppText,
  getPaymentStatusMeta,
  getPaymentTypeLabel,
} from '@/lib/payment-utils';
import {
  escapeCsvCell,
  formatTimeID,
  formatDateID,
  generateWhatsAppReportText,
  getAttendanceStatusLabel,
  getWIBParts,
  isPunctualStatus,
  toWIBDateString,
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
  Receipt,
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
import { AdminPaymentApplicationsTab } from '@/components/admin/tabs/AdminPaymentApplicationsTab';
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
import { PaymentApplicationModal } from '@/components/admin/modals/PaymentApplicationModal';
import { VendorModal } from '@/components/admin/modals/VendorModal';
import { PaymentApplicationPrintModal } from '@/components/admin/payments/PaymentApplicationPrintSheet';

type AdminTab =
  | 'overview'
  | 'attendance'
  | 'site_reports'
  | 'reports'
  | 'payment_applications'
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
  const setLegacyActiveTab = (tab: Exclude<AdminTab, 'payment_applications'>) => {
    setActiveTab(tab);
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
      const now = new Date();
      const formattedWib = toWIBDateString(now);
      const wibParts = getWIBParts(now);
      setReportDate(formattedWib);
      setReportMonth(wibParts.monthIndex);
      setReportYear(wibParts.year);
      setTodayStr(formattedWib);
      setCurrentPrintDate(formatDateID(now.toISOString()));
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

  // Payment Application & Master Vendor State
  const [paymentApplications, setPaymentApplications] = useState<PaymentApplication[]>([]);
  const [paymentVendors, setPaymentVendors] = useState<PaymentVendor[]>([]);
  const [paymentStorageInfo, setPaymentStorageInfo] = useState<
    | {
        defaultProvider: 'supabase' | 'gdrive';
        gdriveReady: boolean;
        supabaseReady: boolean;
      }
    | undefined
  >(undefined);
  const [isLoadingPayments, setIsLoadingPayments] = useState<boolean>(false);
  const [paymentModalMode, setPaymentModalMode] = useState<'create' | 'edit' | 'duplicate' | null>(null);
  const [paymentModalApp, setPaymentModalApp] = useState<PaymentApplication | null>(null);
  const [deletingPaymentApp, setDeletingPaymentApp] = useState<PaymentApplication | null>(null);
  const [printingPaymentApp, setPrintingPaymentApp] = useState<PaymentApplication | null>(null);
  const [showAddVendorModal, setShowAddVendorModal] = useState<boolean>(false);
  const [editingVendor, setEditingVendor] = useState<PaymentVendor | null>(null);
  const [deletingVendor, setDeletingVendor] = useState<PaymentVendor | null>(null);

  const showToast = useCallback((message: string, duration = 3500) => {
    setSaveNotification(message);
    setTimeout(() => setSaveNotification(null), duration);
  }, []);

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

  // Load Dashboard Data secara paralel (Promise.all) tanpa duplikasi fungsi
  const loadDashboardData = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    setIsLoading(true);
    setIsLoadingPayments(true);

    const paymentsPromise = fetch('/api/admin/payment-applications?limit=200')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    const vendorsPromise = fetch('/api/admin/payment-vendors')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

    try {
      const supabase = createClient();
      if (!supabase) {
        const [paymentsJson, vendorsJson] = await Promise.all([
          paymentsPromise,
          vendorsPromise,
        ]);

        setProfiles(MOCK_USERS);
        setDailyReports(MOCK_DAILY_REPORTS);
        setPaymentApplications(
          Array.isArray(paymentsJson?.data)
            ? paymentsJson.data
            : MOCK_PAYMENT_APPLICATIONS
        );
        if (paymentsJson?.storageInfo) {
          setPaymentStorageInfo(paymentsJson.storageInfo);
        }
        setPaymentVendors(
          Array.isArray(vendorsJson?.data)
            ? vendorsJson.data
            : MOCK_PAYMENT_VENDORS
        );
        return;
      }

      const [
        profilesRes,
        siteRes,
        attendancesRes,
        reportsJson,
        paymentsJson,
        vendorsJson,
      ] = await Promise.all([
        supabase
          .from('profiles')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('project_sites')
          .select('*')
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('attendances')
          .select('*')
          .order('check_in_time', { ascending: false })
          .limit(1000),
        fetch('/api/reports?limit=200')
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        paymentsPromise,
        vendorsPromise,
      ]);

      const profilesData = profilesRes.data;
      if (profilesData && profilesData.length > 0) {
        setProfiles(profilesData);
      } else {
        setProfiles(MOCK_USERS);
      }

      const siteData = siteRes.data;
      if (siteData) {
        setSite({ ...DEFAULT_SITE, ...siteData });
        setSiteForm((prev) => ({
          ...prev,
          name: siteData.name || prev.name,
          address: siteData.address || prev.address,
          latitude: siteData.latitude ?? prev.latitude,
          longitude: siteData.longitude ?? prev.longitude,
          radius_meters: siteData.radius_meters || prev.radius_meters,
          work_start_time: siteData.work_start_time || prev.work_start_time,
          work_end_time: siteData.work_end_time || prev.work_end_time,
          late_tolerance_minutes: siteData.late_tolerance_minutes ?? prev.late_tolerance_minutes,
          work_days: siteData.work_days || prev.work_days,
          require_selfie: siteData.require_selfie ?? prev.require_selfie,
          max_gps_accuracy: siteData.max_gps_accuracy || prev.max_gps_accuracy,
          allow_overtime: siteData.allow_overtime ?? prev.allow_overtime,
          emergency_contact: siteData.emergency_contact || prev.emergency_contact,
          announcement: siteData.announcement || prev.announcement,
        }));
      }

      const attendancesData = attendancesRes.data;
      if (attendancesData) {
        const profileMap = new Map(
          (profilesData || MOCK_USERS).map((p: UserProfile) => [p.id, p])
        );
        const enriched = attendancesData.map((att: AttendanceRecord) => ({
          ...att,
          user:
            profileMap.get(att.user_id) ||
            ({
              full_name: 'Staff Lapangan',
              job_position: 'Pekerja Proyek',
            } as UserProfile),
        }));
        setAttendances(enriched);
      }

      if (reportsJson?.data && Array.isArray(reportsJson.data)) {
        setDailyReports(reportsJson.data);
      }

      setPaymentApplications(
        Array.isArray(paymentsJson?.data)
          ? paymentsJson.data
          : MOCK_PAYMENT_APPLICATIONS
      );
      if (paymentsJson?.storageInfo) {
        setPaymentStorageInfo(paymentsJson.storageInfo);
      }
      setPaymentVendors(
        Array.isArray(vendorsJson?.data)
          ? vendorsJson.data
          : MOCK_PAYMENT_VENDORS
      );
    } catch (err) {
      console.warn('Error loading dashboard data:', err);
    } finally {
      setIsLoadingPayments(false);
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadDashboardData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadDashboardData]);

  // Save Settings Helper (melalui API server terproteksi dengan validasi error nyata)
  const handleSaveSettings = async (sectionName: string, payload: Partial<SiteFormData>) => {
    setIsSaving(true);
    setSaveNotification(null);

    const merged = { ...siteForm, ...payload };
    setSiteForm(merged);

    try {
      const res = await fetch('/api/admin/site', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: site.id || DEFAULT_SITE.id,
          ...merged,
        }),
      });

      const resJson = await res.json();
      if (!res.ok) {
        throw new Error(resJson.error || 'Gagal menyimpan pengaturan proyek');
      }

      setSite((prev) => ({ ...prev, ...(resJson.data || merged) }));
      setSaveNotification(`Pengaturan ${sectionName} berhasil disimpan ke sistem Yayasan Guang Ji!`);
      setTimeout(() => setSaveNotification(null), 4000);
    } catch (err) {
      console.warn('Gagal menyimpan ke server:', err);
      const errMsg = err instanceof Error ? err.message : 'Gagal menyimpan ke database';
      setSaveNotification(`Gagal menyimpan pengaturan ${sectionName}: ${errMsg}`);
      setTimeout(() => setSaveNotification(null), 5000);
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
      if (statusFilter === 'present' && !isPunctualStatus(item.status)) return false;
      if (statusFilter === 'late' && item.status !== 'late') return false;

      // Date filter (akurat zona waktu WIB)
      if (dateFilter !== 'all') {
        if (dateFilter === 'today') {
          if (!todayStr || toWIBDateString(item.check_in_time) !== todayStr) return false;
        } else if (dateFilter === '7days') {
          const itemTime = new Date(item.check_in_time).getTime();
          const nowMs = todayStr ? new Date(`${todayStr}T23:59:59+07:00`).getTime() : 0;
          if (nowMs && nowMs - itemTime > 7 * 86400000) return false;
        }
      }

      return true;
    });
  }, [attendances, searchQuery, statusFilter, dateFilter, todayStr]);

  // Helper CSV Downloader berbasis Blob + UTF-8 BOM (aman terhadap karakter '#', koma, kutip, dan file besar)
  const downloadCsv = (filename: string, headers: string[], rows: (string | number | null | undefined)[][]) => {
    const csvLines = [
      headers.map((h) => escapeCsvCell(h)).join(','),
      ...rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(',')),
    ];
    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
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
      item.check_in_photo_url || '-',
      item.check_out_time ? formatTimeID(item.check_out_time) : '-',
      item.check_out_photo_url || '-',
      getAttendanceStatusLabel(item.status),
      item.notes || '-',
    ]);

    downloadCsv(
      `Rekap_Absensi_Guang_Ming_${todayStr || toWIBDateString(new Date())}.csv`,
      headers,
      rows
    );
  };

  // Metrics Calculations (Akurat Kalender WIB)
  const metrics = useMemo(() => {
    const total = profiles.length;
    const activeStaff = profiles.filter((p) => p.is_active !== false).length;

    const todayList = todayStr
      ? attendances.filter((a) => toWIBDateString(a.check_in_time) === todayStr)
      : [];
    const presentToday = todayList.length;
    const lateToday = todayList.filter((a) => a.status === 'late').length;
    const onTimeToday = todayList.filter((a) => isPunctualStatus(a.status)).length;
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

  // 1. Calculations - Daily Report (Akurat Kalender WIB)
  const dailyAttendanceMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    attendances.forEach((att) => {
      const wibDateStr = toWIBDateString(att.check_in_time);
      if (wibDateStr === reportDate) {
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
        status: (att ? att.status : 'absent') as AttendanceRecord['status'] | 'absent',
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
      const statusText = !att ? 'Belum Presensi' : getAttendanceStatusLabel(att.status);
      return [
        idx + 1,
        row.profile.full_name,
        row.profile.job_position || '-',
        row.profile.email || '-',
        reportDate,
        statusText,
        att?.check_in_time ? formatTimeID(att.check_in_time) : '-',
        att?.check_in_distance_meters ? Math.round(att.check_in_distance_meters) : '-',
        att?.check_in_photo_url || '-',
        att?.check_out_time ? formatTimeID(att.check_out_time) : '-',
        att?.check_out_photo_url || '-',
        att ? formatDuration(att.check_in_time, att.check_out_time) : '-',
        att?.notes || '-',
      ];
    });
    downloadCsv(`Laporan_Harian_GuangJi_${reportDate}.csv`, headers, rows);
  };

  // 2. Calculations - Monthly Report (Akurat Kalender WIB)
  const monthlyStaffSummary = useMemo(() => {
    return profiles.map((staff) => {
      const staffAtts = attendances.filter((att) => {
        if (att.user_id !== staff.id) return false;
        const wib = getWIBParts(att.check_in_time);
        return wib.monthIndex === reportMonth && wib.year === reportYear;
      });

      const totalDays = staffAtts.length;
      const onTimeDays = staffAtts.filter((a) => isPunctualStatus(a.status)).length;
      const lateDays = staffAtts.filter((a) => a.status === 'late').length;

      let totalMinutes = 0;
      let checkInMinutesSum = 0;

      staffAtts.forEach((a) => {
        if (a.check_in_time && a.check_out_time) {
          const start = new Date(a.check_in_time).getTime();
          const end = new Date(a.check_out_time).getTime();
          totalMinutes += Math.max(0, Math.floor((end - start) / 60000));
        }
        const wib = getWIBParts(a.check_in_time);
        checkInMinutesSum += wib.hour * 60 + wib.minute;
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
      item.staff.full_name,
      item.staff.job_position || '-',
      item.staff.email || '-',
      monthName,
      reportYear,
      item.totalDays,
      item.onTimeDays,
      item.lateDays,
      item.durationStr,
      item.avgCheckInStr,
      `${item.attendanceRate}%`,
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
    const onTime = selectedStaffRecords.filter((a) => isPunctualStatus(a.status)).length;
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
    const rows = selectedStaffRecords.map((att, idx) => [
      idx + 1,
      selectedStaffProfile.full_name,
      selectedStaffProfile.job_position || '-',
      formatDateID(att.check_in_time),
      formatTimeID(att.check_in_time),
      Math.round(att.check_in_distance_meters),
      att.check_in_photo_url || '-',
      att.check_out_time ? formatTimeID(att.check_out_time) : '-',
      att.check_out_photo_url || '-',
      formatDuration(att.check_in_time, att.check_out_time),
      getAttendanceStatusLabel(att.status),
      att.notes || '-',
    ]);
    const safeName = selectedStaffProfile.full_name.replace(/[^a-zA-Z0-9]/g, '_');
    downloadCsv(`Rekap_Staff_${safeName}_${reportYear}.csv`, headers, rows);
  };

  const handlePrint = () => {
    window.print();
  };

  // Site Diary Filtering & Correlation Calculations
  const reportsToday = useMemo(() => {
    return dailyReports.filter(
      (r) =>
        r.report_date === todayStr ||
        (r.created_at && toWIBDateString(r.created_at) === todayStr)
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
          rep.report_date === todayStr ||
          (rep.created_at && toWIBDateString(rep.created_at) === todayStr);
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
      rep.reporter?.full_name || '-',
      rep.reporter?.job_position || '-',
      rep.zone_name,
      rep.weather_condition,
      rep.worker_headcount || 0,
      rep.work_completed,
      rep.work_planned_tomorrow || '-',
      rep.obstacles || '-',
      `${rep.latitude}, ${rep.longitude}`,
      rep.photo_url,
    ]);
    downloadCsv(`Site_Diary_GuangJi_${todayStr}.csv`, headers, rows);
  };

  // Payment Application & Master Vendor Handlers
  const refreshPaymentData = useCallback(async () => {
    const [paymentsJson, vendorsJson] = await Promise.all([
      fetch('/api/admin/payment-applications?limit=200')
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch('/api/admin/payment-vendors')
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]);

    if (Array.isArray(paymentsJson?.data)) {
      setPaymentApplications(paymentsJson.data);
    }
    if (paymentsJson?.storageInfo) {
      setPaymentStorageInfo(paymentsJson.storageInfo);
    }
    if (Array.isArray(vendorsJson?.data)) {
      setPaymentVendors(vendorsJson.data);
    }
  }, []);

  const handleCreatePaymentApplication = (presetVendor?: PaymentVendor) => {
    if (!presetVendor) {
      setPaymentModalApp(null);
      setPaymentModalMode('create');
      return;
    }

    const draftDate = todayStr || toWIBDateString(new Date());
    const presetApp: PaymentApplication = {
      id: '',
      site_id: site.id || DEFAULT_SITE.id,
      vendor_id: presetVendor.id,
      document_no: '',
      revision: 1,
      company_name: presetVendor.company_name || '',
      company_code: presetVendor.company_code || '',
      location_name: presetVendor.location_name || '',
      location_code: presetVendor.location_code || '',
      application_date: draftDate,
      cost_center_code: presetVendor.default_cost_center_code || '',
      payee_name: presetVendor.payee_name || '',
      payee_id_no: presetVendor.payee_id_no || '',
      payee_ext_no: presetVendor.payee_ext_no || '',
      project_no: presetVendor.default_project_no || '',
      applicant_id: user?.id || null,
      applicant_name: cleanApplicantDisplayName(user?.full_name),
      number_of_evidences: 0,
      invoice_files: [],
      evidence_files: [],
      usage_description: presetVendor.default_usage || '',
      bank_name: presetVendor.bank_name || '',
      bank_account_no: presetVendor.bank_account_no || '',
      bank_account_holder: presetVendor.bank_account_holder || '',
      is_for_payment: true,
      payment_amount: presetVendor.default_amount || 0,
      is_write_off_advance: false,
      write_off_amount: 0,
      payment_type: presetVendor.default_payment_type || 'unset',
      status: 'submitted',
      superior_name: DEFAULT_SUPERIOR_NAME,
      payment_approved_by: DEFAULT_PAYMENT_APPROVER_NAME,
      payment_approved_title: DEFAULT_PAYMENT_APPROVER_TITLE,
      created_at: new Date().toISOString(),
    };

    setPaymentModalApp(presetApp);
    setPaymentModalMode('create');
  };

  const handleSubmitPaymentApplication = async (formData: FormData, isEdit: boolean) => {
    const res = await fetch('/api/admin/payment-applications', {
      method: isEdit ? 'PATCH' : 'POST',
      body: formData,
    });

    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(resJson?.error || 'Gagal menyimpan Payment Application.');
    }

    if (resJson?.storageInfo) {
      setPaymentStorageInfo(resJson.storageInfo);
    }
    await refreshPaymentData();
    setPaymentModalMode(null);
    setPaymentModalApp(null);

    const docNo = resJson?.data?.document_no || '';
    showToast(
      isEdit
        ? `Payment Application ${docNo} berhasil diperbarui.`
        : `Payment Application ${docNo} berhasil disimpan.`,
      4000
    );
  };

  const handleDeletePaymentApplication = async (app: PaymentApplication) => {
    const res = await fetch(
      `/api/admin/payment-applications?id=${encodeURIComponent(app.id)}`,
      { method: 'DELETE' }
    );

    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(resJson?.error || 'Gagal menghapus Payment Application.');
    }

    setPaymentApplications((prev) => prev.filter((item) => item.id !== app.id));
    setDeletingPaymentApp(null);
    showToast(`Payment Application ${app.document_no} berhasil dihapus.`, 3500);
  };

  const handleQuickPaymentStatusChange = async (
    app: PaymentApplication,
    nextStatus: PaymentApplicationStatus
  ) => {
    try {
      const res = await fetch('/api/admin/payment-applications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: app.id, status: nextStatus }),
      });

      const resJson = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(resJson?.error || 'Gagal mengubah status Payment Application.');
      }

      if (resJson?.data) {
        setPaymentApplications((prev) =>
          prev.map((item) => (item.id === app.id ? resJson.data : item))
        );
      }

      const statusLabel = getPaymentStatusMeta(nextStatus).label;
      showToast(`Status ${app.document_no} diubah menjadi ${statusLabel}.`, 3500);
    } catch (err) {
      console.error(err);
      showToast(
        err instanceof Error ? err.message : 'Gagal mengubah status Payment Application.',
        4000
      );
    }
  };

  const handleCopyPaymentWA = (app: PaymentApplication) => {
    navigator.clipboard.writeText(generatePaymentWhatsAppText(app));
    showToast('Format Payment Application disalin untuk WhatsApp!', 3000);
  };

  const handleExportPaymentCsv = (filteredApps: PaymentApplication[]) => {
    const headers = [
      'No',
      'No. Dokumen',
      'Revisi',
      'Tanggal',
      'Status',
      'Perusahaan',
      'Kode Perusahaan',
      'Lokasi',
      'Penerima',
      'NIK',
      'Bank',
      'No. Rekening',
      'Atas Nama',
      'Cost Center',
      'Project No.',
      'Pemohon',
      'Jumlah Bukti Slip',
      'Keperluan',
      'For Payment',
      'Write-off Advance',
      'No. Advance',
      'Jenis Pembayaran',
      'Superior',
      'Verifikasi Akunting',
      'Tgl Verifikasi',
      'Disetujui Oleh',
      'Jabatan',
      'Tgl Setuju',
      'Kasir',
      'Tgl Bayar',
      'Diterima Oleh',
      'Tgl Terima',
      'Total Nominal',
    ];

    const rows = filteredApps.map((app, idx) => {
      const totalNominal = app.is_for_payment
        ? Number(app.payment_amount || 0)
        : Number(app.write_off_amount || 0);
      return [
        idx + 1,
        app.document_no,
        app.revision ?? 1,
        app.application_date,
        getPaymentStatusMeta(app.status).label,
        app.company_name,
        app.company_code || '-',
        app.location_name || '-',
        app.payee_name,
        app.payee_id_no || '-',
        app.bank_name || '-',
        app.bank_account_no || '-',
        app.bank_account_holder || '-',
        app.cost_center_code || '-',
        app.project_no || '-',
        app.applicant_name,
        app.number_of_evidences ?? app.evidence_files?.length ?? 0,
        (app.usage_description || '-').replace(/\r?\n/g, ' | '),
        app.is_for_payment ? 'Ya' : 'Tidak',
        app.is_write_off_advance ? 'Ya' : 'Tidak',
        app.advance_no || '-',
        getPaymentTypeLabel(app.payment_type),
        app.superior_name || '-',
        app.accounting_verified_by || '-',
        app.accounting_verified_date || '-',
        app.payment_approved_by || '-',
        app.payment_approved_title || '-',
        app.payment_approved_date || '-',
        app.cashier_name || '-',
        app.cashier_date || '-',
        app.received_by_name || '-',
        app.received_date || '-',
        totalNominal,
      ];
    });

    downloadCsv(
      `Payment_Applications_GuangJi_${todayStr || toWIBDateString(new Date())}.csv`,
      headers,
      rows
    );
    showToast(`${filteredApps.length} Payment Application berhasil diekspor ke CSV.`, 3000);
  };

  const handleSaveVendor = async (
    data: Partial<PaymentVendor> & { company_name: string; payee_name: string },
    editingId?: string
  ) => {
    const isEdit = Boolean(editingId);
    const res = await fetch('/api/admin/payment-vendors', {
      method: isEdit ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(isEdit ? { id: editingId, ...data } : data),
    });

    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(resJson?.error || 'Gagal menyimpan data master vendor.');
    }

    const vendorsJson = await fetch('/api/admin/payment-vendors')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

    if (Array.isArray(vendorsJson?.data)) {
      setPaymentVendors(vendorsJson.data);
    } else if (resJson?.data) {
      setPaymentVendors((prev) =>
        isEdit
          ? prev.map((v) => (v.id === editingId ? resJson.data : v))
          : [...prev, resJson.data]
      );
    }

    setShowAddVendorModal(false);
    setEditingVendor(null);
    showToast(
      isEdit
        ? `Master Vendor ${data.company_name} berhasil diperbarui.`
        : `Master Vendor ${data.company_name} berhasil ditambahkan.`,
      3500
    );
  };

  const handleDeleteVendor = async (vendor: PaymentVendor) => {
    const res = await fetch(
      `/api/admin/payment-vendors?id=${encodeURIComponent(vendor.id)}`,
      { method: 'DELETE' }
    );

    const resJson = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(resJson?.error || 'Gagal menghapus master vendor.');
    }

    setPaymentVendors((prev) => prev.filter((v) => v.id !== vendor.id));
    setDeletingVendor(null);
    showToast(`Master Vendor ${vendor.company_name} berhasil dihapus.`, 3500);
  };

  const handleToggleVendorActive = async (vendor: PaymentVendor) => {
    try {
      const nextActive = !vendor.is_active;
      const res = await fetch('/api/admin/payment-vendors', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: vendor.id, is_active: nextActive }),
      });

      const resJson = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(resJson?.error || 'Gagal mengubah status vendor.');
      }

      setPaymentVendors((prev) =>
        prev.map((v) =>
          v.id === vendor.id ? resJson?.data || { ...v, is_active: nextActive } : v
        )
      );
      showToast(
        `Status vendor ${vendor.company_name} diubah menjadi ${nextActive ? 'AKTIF' : 'NONAKTIF'}.`,
        3000
      );
    } catch (err) {
      console.error(err);
      showToast(
        err instanceof Error ? err.message : 'Gagal mengubah status vendor.',
        4000
      );
    }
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
    { id: 'payment_applications' as AdminTab, label: 'Payment Application', icon: Receipt, count: paymentApplications.length, badge: 'Admin' },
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
        <div className="fixed top-4 right-4 z-[60] max-w-md px-4 py-3 bg-gradient-to-r from-emerald-600 to-emerald-700 text-white text-xs font-semibold rounded-2xl shadow-2xl flex items-center gap-2.5 border border-emerald-400/40 animate-in fade-in slide-in-from-top-4 duration-300">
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
                onClick={() => setActiveTab(item.id)}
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
                onClick={() => setActiveTab(item.id)}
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
              <span className="capitalize">
                {navItems.find((n) => n.id === activeTab)?.label || activeTab}
              </span>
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
              setActiveTab={setLegacyActiveTab}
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
              setActiveTab={setLegacyActiveTab}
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

          {activeTab === 'payment_applications' && (
            <AdminPaymentApplicationsTab
              applications={paymentApplications}
              vendors={paymentVendors}
              isLoading={isLoadingPayments}
              storageInfo={paymentStorageInfo}
              onCreateApplication={handleCreatePaymentApplication}
              onEditApplication={(app) => {
                setPaymentModalApp(app);
                setPaymentModalMode('edit');
              }}
              onDuplicateApplication={(app) => {
                setPaymentModalApp(app);
                setPaymentModalMode('duplicate');
              }}
              onDeleteApplication={(app) => setDeletingPaymentApp(app)}
              onPrintApplication={(app) => setPrintingPaymentApp(app)}
              onQuickStatusChange={handleQuickPaymentStatusChange}
              onCopyWA={handleCopyPaymentWA}
              onExportCsv={handleExportPaymentCsv}
              onAddVendor={() => setShowAddVendorModal(true)}
              onEditVendor={(vendor) => setEditingVendor(vendor)}
              onDeleteVendor={(vendor) => setDeletingVendor(vendor)}
              onToggleVendorActive={handleToggleVendorActive}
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

      {/* ============================================================ */}
      {/* MODAL 5: PAYMENT APPLICATION MODAL */}
      {/* ============================================================ */}
      {(paymentModalMode || deletingPaymentApp) && (
        <PaymentApplicationModal
          key={`${paymentModalMode ?? 'closed'}-${paymentModalApp?.id || paymentModalApp?.vendor_id || deletingPaymentApp?.id || 'new'}`}
          mode={paymentModalMode}
          initialApplication={paymentModalApp}
          deletingApplication={deletingPaymentApp}
          vendors={paymentVendors}
          existingDocNos={paymentApplications.map((a) => a.document_no)}
          currentAdminName={user.full_name || 'Admin Proyek'}
          storageInfo={paymentStorageInfo}
          onClose={() => {
            setPaymentModalMode(null);
            setPaymentModalApp(null);
          }}
          onCloseDelete={() => setDeletingPaymentApp(null)}
          onSubmitForm={handleSubmitPaymentApplication}
          onConfirmDelete={handleDeletePaymentApplication}
          onOpenAddVendor={() => setShowAddVendorModal(true)}
        />
      )}

      {/* ============================================================ */}
      {/* MODAL 6: MASTER VENDOR MODAL (DI ATAS MODAL PA) */}
      {/* ============================================================ */}
      {(showAddVendorModal || editingVendor || deletingVendor) && (
        <VendorModal
          key={
            editingVendor?.id ||
            deletingVendor?.id ||
            (showAddVendorModal ? 'vendor-add' : 'vendor-idle')
          }
          showAddModal={showAddVendorModal}
          editingVendor={editingVendor}
          deletingVendor={deletingVendor}
          onCloseAdd={() => setShowAddVendorModal(false)}
          onCloseEdit={() => setEditingVendor(null)}
          onCloseDelete={() => setDeletingVendor(null)}
          onSubmitSave={handleSaveVendor}
          onConfirmDelete={handleDeleteVendor}
        />
      )}

      {/* ============================================================ */}
      {/* MODAL 7: PAYMENT APPLICATION PRINT PREVIEW MODAL */}
      {/* ============================================================ */}
      <PaymentApplicationPrintModal
        key={printingPaymentApp?.id || 'payment-print-idle'}
        application={printingPaymentApp}
        onClose={() => setPrintingPaymentApp(null)}
        onEdit={(app) => {
          setPrintingPaymentApp(null);
          setPaymentModalApp(app);
          setPaymentModalMode('edit');
        }}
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
