import { NextRequest, NextResponse } from 'next/server';
import { SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_SITE, MOCK_DAILY_REPORTS, MOCK_USERS } from '@/lib/mock-data';
import {
  createPrivilegedOrSessionClient,
  requireAdminUser,
  requireAuthenticatedUser,
} from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { getDayNameID, toWIBDateString } from '@/lib/utils';
import { DailySiteReport, ReportPhotoItem } from '@/types/attendance';

const isValidUUID = (id?: string) =>
  Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

async function uploadBufferToReportBucket(
  supabase: SupabaseClient,
  fileName: string,
  buffer: Buffer,
  contentType: string = 'image/jpeg'
): Promise<string> {
  const { error: uploadError } = await supabase.storage
    .from('site-reports')
    .upload(fileName, buffer, {
      contentType,
      upsert: true,
    });

  if (!uploadError) {
    const { data: publicUrlData } = supabase.storage
      .from('site-reports')
      .getPublicUrl(fileName);
    if (publicUrlData?.publicUrl) return publicUrlData.publicUrl;
  }

  // Fallback ke bucket attendance-photos jika bucket site-reports belum dibuat
  const { error: fallbackError } = await supabase.storage
    .from('attendance-photos')
    .upload(fileName, buffer, {
      contentType,
      upsert: true,
    });

  if (!fallbackError) {
    const { data: publicUrlData } = supabase.storage
      .from('attendance-photos')
      .getPublicUrl(fileName);
    if (publicUrlData?.publicUrl) return publicUrlData.publicUrl;
  }

  throw new Error(
    fallbackError?.message ||
      uploadError?.message ||
      'Gagal mengunggah foto ke Supabase Storage.'
  );
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get('date');
    const userId = searchParams.get('userId');
    const siteId = searchParams.get('siteId');
    const rawLimit = Number(searchParams.get('limit') || 150);
    const safeLimit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(1, rawLimit), 500)
      : 150;

    if (isSupabaseConfigured()) {
      const auth = await requireAuthenticatedUser();
      if (!auth.ok) return auth.response;

      const supabase = await createPrivilegedOrSessionClient();
      if (supabase) {
        let query = supabase
          .from('daily_site_reports')
          .select('*')
          .order('report_date', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(safeLimit);

        if (date) {
          query = query.eq('report_date', date);
        }
        if (userId) {
          query = query.eq('reporter_id', userId);
        }
        if (siteId) {
          query = query.eq('site_id', siteId);
        }

        const { data: rawReports, error } = await query;
        if (!error && Array.isArray(rawReports)) {
          if (rawReports.length === 0) {
            return NextResponse.json({ success: true, data: [] });
          }

          // Ambil hanya profil & site yang direferensikan secara paralel (menghindari over-fetching)
          const reporterIds = Array.from(
            new Set(rawReports.map((r) => r.reporter_id).filter(isValidUUID))
          );
          const siteIds = Array.from(
            new Set(rawReports.map((r) => r.site_id).filter(isValidUUID))
          );

          const [profilesRes, sitesRes] = await Promise.all([
            reporterIds.length > 0
              ? supabase.from('profiles').select('*').in('id', reporterIds)
              : Promise.resolve({ data: [] }),
            siteIds.length > 0
              ? supabase.from('project_sites').select('*').in('id', siteIds)
              : Promise.resolve({ data: [] }),
          ]);

          const profileMap = new Map(
            (profilesRes.data || []).map((p) => [p.id, p])
          );
          const siteMap = new Map(
            (sitesRes.data || []).map((s) => [s.id, s])
          );

          const enriched = rawReports.map((r: DailySiteReport) => ({
            ...r,
            reporter:
              profileMap.get(r.reporter_id) ||
              MOCK_USERS.find((p) => p.id === r.reporter_id) || {
                id: r.reporter_id,
                full_name: 'Staff Lapangan',
                role: 'staff',
                job_position: 'Pengawas Lapangan',
              },
            site: siteMap.get(r.site_id) || DEFAULT_SITE,
          }));

          return NextResponse.json({ success: true, data: enriched });
        }
      }
    }

    // Fallback Mock Data (Hanya jika Supabase belum dikonfigurasi)
    let reports = [...MOCK_DAILY_REPORTS];
    if (date) {
      reports = reports.filter((r) => r.report_date === date);
    }
    if (userId) {
      reports = reports.filter((r) => r.reporter_id === userId);
    }
    if (siteId) {
      reports = reports.filter((r) => r.site_id === siteId);
    }

    return NextResponse.json({ success: true, data: reports.slice(0, safeLimit) });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal mengambil data laporan harian';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

interface ParsedReportInput {
  reporterId?: string;
  siteId?: string;
  reportDate?: string;
  workDayName: string;
  workHours: string;
  contractorName: string;
  zoneName: string;
  weatherCondition: DailySiteReport['weather_condition'];
  weatherTimeline: unknown[];
  workerHeadcount: number;
  staffTotal: number;
  manpowerTotal: number;
  totalWorkers: number;
  staffBreakdown: unknown;
  manpowerBreakdown: unknown;
  workCategory: string;
  workItems: string[];
  workCompleted: string;
  workPlannedTomorrow: string;
  obstacles: string;
  latitude?: number;
  longitude?: number;
  uploadedFiles: Array<{ file: File; caption: string; id: string }>;
  rawPhotosList: ReportPhotoItem[];
}

async function parseReportRequest(req: NextRequest): Promise<ParsedReportInput> {
  const contentType = req.headers.get('content-type') || '';

  if (contentType.includes('multipart/form-data')) {
    const formData = await req.formData();
    const metadataRaw = formData.get('payload');
    const body = metadataRaw ? JSON.parse(String(metadataRaw)) : {};

    const files = formData.getAll('photos');
    const captionsRaw = formData.get('captions');
    const captions: string[] = captionsRaw ? JSON.parse(String(captionsRaw)) : [];

    const uploadedFiles: Array<{ file: File; caption: string; id: string }> = [];
    files.forEach((entry, idx) => {
      if (entry instanceof File) {
        uploadedFiles.push({
          file: entry,
          caption: captions[idx] || '',
          id: `photo_${Date.now()}_${idx + 1}`,
        });
      }
    });

    return {
      reporterId: body.reporterId,
      siteId: body.siteId,
      reportDate: body.reportDate,
      workDayName: body.workDayName || 'Selasa',
      workHours: body.workHours || 'Jam 08.00 sd 17.00 WIB',
      contractorName: body.contractorName || 'PT. BERCA BUANA SAKTI',
      zoneName: body.zoneName || '',
      weatherCondition: body.weatherCondition || 'sunny',
      weatherTimeline: Array.isArray(body.weatherTimeline) ? body.weatherTimeline : [],
      workerHeadcount: Number(body.workerHeadcount) || 25,
      staffTotal: Number(body.staffTotal) || 17,
      manpowerTotal: Number(body.manpowerTotal) || 25,
      totalWorkers: Number(body.totalWorkers) || 42,
      staffBreakdown: body.staffBreakdown,
      manpowerBreakdown: body.manpowerBreakdown,
      workCategory: body.workCategory || 'PEKERJAAN PERSIAPAN',
      workItems: Array.isArray(body.workItems) ? body.workItems : [],
      workCompleted: body.workCompleted || '',
      workPlannedTomorrow: body.workPlannedTomorrow || '',
      obstacles: body.obstacles || '',
      latitude: body.latitude !== undefined ? Number(body.latitude) : undefined,
      longitude: body.longitude !== undefined ? Number(body.longitude) : undefined,
      uploadedFiles,
      rawPhotosList: Array.isArray(body.photos) ? body.photos : [],
    };
  }

  const body = await req.json();
  const rawPhotosList: ReportPhotoItem[] =
    Array.isArray(body.photos) && body.photos.length > 0
      ? body.photos
      : Array.isArray(body.documentationPhotos) && body.documentationPhotos.length > 0
      ? body.documentationPhotos
      : body.photoBase64
      ? [{ id: 'photo_1', url: body.photoBase64, caption: 'Dokumentasi Lapangan' }]
      : [];

  return {
    reporterId: body.reporterId,
    siteId: body.siteId,
    reportDate: body.reportDate,
    workDayName: body.workDayName || 'Selasa',
    workHours: body.workHours || 'Jam 08.00 sd 17.00 WIB',
    contractorName: body.contractorName || 'PT. BERCA BUANA SAKTI',
    zoneName: body.zoneName || '',
    weatherCondition: body.weatherCondition || 'sunny',
    weatherTimeline: Array.isArray(body.weatherTimeline) ? body.weatherTimeline : [],
    workerHeadcount: Number(body.workerHeadcount) || 25,
    staffTotal: Number(body.staffTotal) || 17,
    manpowerTotal: Number(body.manpowerTotal) || 25,
    totalWorkers: Number(body.totalWorkers) || 42,
    staffBreakdown: body.staffBreakdown,
    manpowerBreakdown: body.manpowerBreakdown,
    workCategory: body.workCategory || 'PEKERJAAN PERSIAPAN',
    workItems: Array.isArray(body.workItems) ? body.workItems : [],
    workCompleted: body.workCompleted || '',
    workPlannedTomorrow: body.workPlannedTomorrow || '',
    obstacles: body.obstacles || '',
    latitude: body.latitude !== undefined ? Number(body.latitude) : undefined,
    longitude: body.longitude !== undefined ? Number(body.longitude) : undefined,
    uploadedFiles: [],
    rawPhotosList,
  };
}

export async function POST(req: NextRequest) {
  try {
    const parsed = await parseReportRequest(req);
    const hasPhotos = parsed.uploadedFiles.length > 0 || parsed.rawPhotosList.length > 0;

    if (!parsed.zoneName.trim() || !parsed.workCompleted.trim() || !hasPhotos) {
      return NextResponse.json(
        {
          error:
            'Parameter tidak lengkap: Zona, Rincian Pekerjaan, dan minimal 1 Foto Progres wajib diisi.',
        },
        { status: 400 }
      );
    }

    const todayWIB = toWIBDateString(new Date());
    let safeReporterId = isValidUUID(parsed.reporterId)
      ? parsed.reporterId!
      : '00000000-0000-0000-0000-000000000001';
    const safeSiteId = isValidUUID(parsed.siteId)
      ? parsed.siteId!
      : '11111111-1111-1111-1111-111111111111';
    let finalReportDate = parsed.reportDate || todayWIB;
    let finalWorkDayName = parsed.workDayName || getDayNameID(finalReportDate);

    // Simpan ke Supabase jika terkonfigurasi
    if (isSupabaseConfigured()) {
      const auth = await requireAuthenticatedUser();
      if (!auth.ok) return auth.response;

      // Cegah spoofing reporterId & kunci backdate hanya untuk Admin
      safeReporterId =
        auth.context.isAdmin && isValidUUID(parsed.reporterId)
          ? parsed.reporterId!
          : auth.context.userId;

      if (!auth.context.isAdmin) {
        finalReportDate = todayWIB;
        finalWorkDayName = getDayNameID(todayWIB);
      }

      const supabase = await createPrivilegedOrSessionClient();
      if (supabase) {
        const batchTs = Date.now();
        let processedPhotos: ReportPhotoItem[] = [];

        // 1A. Upload paralel file biner dari FormData
        if (parsed.uploadedFiles.length > 0) {
          processedPhotos = await Promise.all(
            parsed.uploadedFiles.map(async (item, idx) => {
              const arrayBuf = await item.file.arrayBuffer();
              const buffer = Buffer.from(arrayBuf);
              const fileName = `${safeReporterId}/report-${batchTs}-${idx + 1}.jpg`;
              const publicUrl = await uploadBufferToReportBucket(
                supabase,
                fileName,
                buffer,
                item.file.type || 'image/jpeg'
              );
              return {
                id: item.id,
                url: publicUrl,
                caption: item.caption,
              };
            })
          );
        } else {
          // 1B. Upload paralel foto Base64 dari payload JSON (backward compatible)
          processedPhotos = await Promise.all(
            parsed.rawPhotosList.map(async (item, idx) => {
              if (item.url && item.url.startsWith('data:image/')) {
                const photoBuffer = Buffer.from(
                  item.url.replace(/^data:image\/\w+;base64,/, ''),
                  'base64'
                );
                const fileName = `${safeReporterId}/report-${batchTs}-${idx + 1}.jpg`;
                const publicUrl = await uploadBufferToReportBucket(
                  supabase,
                  fileName,
                  photoBuffer,
                  'image/jpeg'
                );
                return {
                  ...item,
                  url: publicUrl,
                };
              }
              return item;
            })
          );
        }

        const primaryUploadedUrl = processedPhotos[0]?.url || '';

        let { data, error } = await supabase
          .from('daily_site_reports')
          .insert({
            site_id: safeSiteId,
            reporter_id: safeReporterId,
            report_date: finalReportDate,
            work_day_name: finalWorkDayName,
            work_hours: parsed.workHours,
            contractor_name: parsed.contractorName,
            zone_name: parsed.zoneName.trim(),
            work_category: parsed.workCategory,
            work_items: parsed.workItems,
            staff_breakdown: parsed.staffBreakdown,
            manpower_breakdown: parsed.manpowerBreakdown,
            weather_timeline: parsed.weatherTimeline,
            staff_total: Number(parsed.staffTotal) || 0,
            manpower_total: Number(parsed.manpowerTotal) || 0,
            total_workers: Number(parsed.totalWorkers) || 0,
            weather_condition: parsed.weatherCondition,
            worker_headcount: Number(parsed.workerHeadcount) || 0,
            work_completed: parsed.workCompleted.trim(),
            work_planned_tomorrow: parsed.workPlannedTomorrow.trim() || null,
            obstacles: parsed.obstacles.trim() || null,
            latitude: parsed.latitude ?? null,
            longitude: parsed.longitude ?? null,
            photo_url: primaryUploadedUrl,
            documentation_photos: processedPhotos,
            photos: processedPhotos,
          })
          .select('*')
          .single();

        // Fallback skema minimal jika migrasi kolom tambahan belum dijalankan
        if (error && error.code !== 'PGRST205') {
          const fallbackRes = await supabase
            .from('daily_site_reports')
            .insert({
              site_id: safeSiteId,
              reporter_id: safeReporterId,
              report_date: finalReportDate,
              zone_name: parsed.zoneName.trim(),
              weather_condition: parsed.weatherCondition,
              worker_headcount: Number(parsed.workerHeadcount) || 0,
              work_completed: parsed.workCompleted.trim(),
              work_planned_tomorrow: parsed.workPlannedTomorrow.trim() || null,
              obstacles: parsed.obstacles.trim() || null,
              latitude: parsed.latitude ?? null,
              longitude: parsed.longitude ?? null,
              photo_url: primaryUploadedUrl,
              documentation_photos: processedPhotos,
              photos: processedPhotos,
            })
            .select('*')
            .single();

          if (!fallbackRes.error && fallbackRes.data) {
            data = fallbackRes.data;
            error = null;
          } else {
            error = fallbackRes.error || error;
          }
        }

        if (error) {
          console.error('Supabase daily_site_reports insert error:', error);
          if (error.code === 'PGRST205' || error.message.includes('daily_site_reports')) {
            return NextResponse.json(
              {
                error:
                  "Tabel database 'daily_site_reports' belum dibuat di Supabase. Harap jalankan script SQL migrasi (di supabase/schema.sql) pada Supabase SQL Editor.",
              },
              { status: 500 }
            );
          }
          return NextResponse.json(
            { error: `Gagal menyimpan ke database Supabase: ${error.message}` },
            { status: 500 }
          );
        }

        if (data) {
          return NextResponse.json({
            success: true,
            data: {
              ...data,
              reporter: auth.context.profile,
              site: DEFAULT_SITE,
            },
          });
        }
      }
    }

    // Fallback Mock Response (Jika Supabase belum disetup)
    const mockPhotos: ReportPhotoItem[] =
      parsed.uploadedFiles.length > 0
        ? await Promise.all(
            parsed.uploadedFiles.map(async (f) => {
              const buf = Buffer.from(await f.file.arrayBuffer());
              return {
                id: f.id,
                url: `data:${f.file.type || 'image/jpeg'};base64,${buf.toString('base64')}`,
                caption: f.caption,
              };
            })
          )
        : parsed.rawPhotosList;

    const reporterUser = MOCK_USERS.find((u) => u.id === safeReporterId) || MOCK_USERS[0];
    const newMockReport: DailySiteReport = {
      id: `rep-${Date.now()}`,
      site_id: safeSiteId,
      site: DEFAULT_SITE,
      reporter_id: safeReporterId,
      reporter: reporterUser,
      report_date: finalReportDate,
      work_day_name: finalWorkDayName,
      work_hours: parsed.workHours,
      contractor_name: parsed.contractorName,
      zone_name: parsed.zoneName.trim(),
      work_category: parsed.workCategory,
      work_items:
        parsed.workItems.length > 0
          ? parsed.workItems
          : parsed.workCompleted.split('\n').filter(Boolean),
      weather_condition: parsed.weatherCondition,
      weather_timeline: (parsed.weatherTimeline as DailySiteReport['weather_timeline']) || [],
      staff_breakdown: parsed.staffBreakdown as DailySiteReport['staff_breakdown'],
      manpower_breakdown: parsed.manpowerBreakdown as DailySiteReport['manpower_breakdown'],
      staff_total: Number(parsed.staffTotal) || 0,
      manpower_total: Number(parsed.manpowerTotal) || 0,
      total_workers: Number(parsed.totalWorkers) || 0,
      worker_headcount: Number(parsed.workerHeadcount) || 0,
      work_completed: parsed.workCompleted.trim(),
      work_planned_tomorrow: parsed.workPlannedTomorrow.trim(),
      obstacles: parsed.obstacles.trim(),
      latitude: parsed.latitude || DEFAULT_SITE.latitude,
      longitude: parsed.longitude || DEFAULT_SITE.longitude,
      photo_url: mockPhotos[0]?.url || '',
      photos: mockPhotos,
      documentation_photos: mockPhotos,
      created_at: new Date().toISOString(),
    };

    MOCK_DAILY_REPORTS.unshift(newMockReport);
    return NextResponse.json({ success: true, data: newMockReport });
  } catch (err: unknown) {
    console.error('POST /api/reports error:', err);
    const message =
      err instanceof Error ? err.message : 'Terjadi kesalahan sistem saat mengirim laporan';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// PATCH / PUT: Edit laporan harian & backdate tanggal (Hanya oleh Administrator Terautentikasi)
export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      id,
      reportDate,
      workDayName,
      workHours,
      contractorName,
      zoneName,
      workCategory,
      workCompleted,
      workPlannedTomorrow,
      obstacles,
      weatherCondition,
      weatherTimeline,
      staffTotal,
      manpowerTotal,
      totalWorkers,
      staffBreakdown,
      manpowerBreakdown,
    } = body;

    if (!id) {
      return NextResponse.json({ error: 'ID laporan wajib disertakan.' }, { status: 400 });
    }

    if (isSupabaseConfigured()) {
      const auth = await requireAdminUser();
      if (!auth.ok) return auth.response;

      const supabase = await createPrivilegedOrSessionClient();
      if (supabase) {
        const updates: Record<string, unknown> = {
          updated_at: new Date().toISOString(),
        };

        if (reportDate !== undefined) updates.report_date = reportDate;
        if (workDayName !== undefined) updates.work_day_name = workDayName;
        if (workHours !== undefined) updates.work_hours = workHours;
        if (contractorName !== undefined) updates.contractor_name = contractorName;
        if (zoneName !== undefined) updates.zone_name = zoneName;
        if (workCategory !== undefined) updates.work_category = workCategory;
        if (workCompleted !== undefined) updates.work_completed = workCompleted;
        if (workPlannedTomorrow !== undefined)
          updates.work_planned_tomorrow = workPlannedTomorrow || null;
        if (obstacles !== undefined) updates.obstacles = obstacles || null;
        if (weatherCondition !== undefined) updates.weather_condition = weatherCondition;
        if (weatherTimeline !== undefined) updates.weather_timeline = weatherTimeline;
        if (staffTotal !== undefined) updates.staff_total = Number(staffTotal);
        if (manpowerTotal !== undefined) {
          updates.manpower_total = Number(manpowerTotal);
          updates.worker_headcount = Number(manpowerTotal);
        }
        if (totalWorkers !== undefined) updates.total_workers = Number(totalWorkers);
        if (staffBreakdown !== undefined) updates.staff_breakdown = staffBreakdown;
        if (manpowerBreakdown !== undefined) updates.manpower_breakdown = manpowerBreakdown;

        let { data, error } = await supabase
          .from('daily_site_reports')
          .update(updates)
          .eq('id', id)
          .select('*')
          .single();

        if (
          error &&
          (error.code === '42703' ||
            error.code === 'PGRST204' ||
            error.message?.toLowerCase().includes('updated_at'))
        ) {
          delete updates.updated_at;
          const retryRes = await supabase
            .from('daily_site_reports')
            .update(updates)
            .eq('id', id)
            .select('*')
            .single();
          data = retryRes.data;
          error = retryRes.error;
        }

        if (error) {
          console.error('Update daily_site_reports error:', error);
          return NextResponse.json({ error: error.message }, { status: 500 });
        }

        if (data) {
          const { data: userProf } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', data.reporter_id)
            .maybeSingle();

          const enriched = {
            ...data,
            reporter: userProf || {
              id: data.reporter_id,
              full_name: 'Staff Lapangan',
              role: 'staff',
            },
            site: DEFAULT_SITE,
            updated_at: data.updated_at || new Date().toISOString(),
          };

          return NextResponse.json({
            success: true,
            message: 'Laporan harian berhasil diperbarui oleh Administrator.',
            data: enriched,
          });
        }
      }
    }

    // Fallback Update Mock Data
    const mockIdx = MOCK_DAILY_REPORTS.findIndex((r) => r.id === id);
    if (mockIdx >= 0) {
      MOCK_DAILY_REPORTS[mockIdx] = {
        ...MOCK_DAILY_REPORTS[mockIdx],
        ...(reportDate && { report_date: reportDate }),
        ...(workDayName && { work_day_name: workDayName }),
        ...(zoneName && { zone_name: zoneName }),
        ...(workCategory && { work_category: workCategory }),
        ...(workCompleted && { work_completed: workCompleted }),
        ...(workPlannedTomorrow !== undefined && { work_planned_tomorrow: workPlannedTomorrow }),
        ...(obstacles !== undefined && { obstacles: obstacles }),
        ...(weatherCondition && { weather_condition: weatherCondition }),
        ...(weatherTimeline && { weather_timeline: weatherTimeline }),
        ...(staffTotal !== undefined && { staff_total: Number(staffTotal) }),
        ...(manpowerTotal !== undefined && {
          manpower_total: Number(manpowerTotal),
          worker_headcount: Number(manpowerTotal),
        }),
        ...(totalWorkers !== undefined && { total_workers: Number(totalWorkers) }),
        updated_at: new Date().toISOString(),
      };
      return NextResponse.json({
        success: true,
        message: 'Laporan harian (mock) berhasil diperbarui.',
        data: MOCK_DAILY_REPORTS[mockIdx],
      });
    }

    return NextResponse.json({ error: 'Laporan tidak ditemukan.' }, { status: 404 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memperbarui laporan';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export const PUT = PATCH;

// DELETE: Hapus laporan (Hanya oleh Administrator Terautentikasi)
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    let id = searchParams.get('id');

    if (!id) {
      try {
        const body = await req.json();
        id = body?.id;
      } catch {
        // body mungkin kosong jika via query param
      }
    }

    if (!id) {
      return NextResponse.json({ error: 'ID laporan wajib disertakan.' }, { status: 400 });
    }

    if (isSupabaseConfigured()) {
      const auth = await requireAdminUser();
      if (!auth.ok) return auth.response;

      const supabase = await createPrivilegedOrSessionClient();
      if (supabase) {
        const { error } = await supabase.from('daily_site_reports').delete().eq('id', id);
        if (error) {
          return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ success: true, message: 'Laporan berhasil dihapus.' });
      }
    }

    // Mock delete fallback
    const idx = MOCK_DAILY_REPORTS.findIndex((r) => r.id === id);
    if (idx >= 0) {
      MOCK_DAILY_REPORTS.splice(idx, 1);
    }
    return NextResponse.json({ success: true, message: 'Laporan berhasil dihapus.' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menghapus laporan';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
