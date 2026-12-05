import { NextRequest, NextResponse } from 'next/server';
import { DEFAULT_SITE } from '@/lib/mock-data';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import {
  createPrivilegedOrSessionClient,
  requireAdminUser,
} from '@/lib/supabase/server';

const isValidUUID = (id?: string) =>
  Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

// PATCH: Simpan pengaturan lokasi proyek, jam kerja, akurasi GPS, dan pengumuman (Khusus Admin)
export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const targetId = isValidUUID(body.id) ? body.id : DEFAULT_SITE.id;

    const payload = {
      id: targetId,
      name: body.name || DEFAULT_SITE.name,
      address: body.address ?? DEFAULT_SITE.address,
      latitude: Number.isFinite(Number(body.latitude))
        ? Number(body.latitude)
        : DEFAULT_SITE.latitude,
      longitude: Number.isFinite(Number(body.longitude))
        ? Number(body.longitude)
        : DEFAULT_SITE.longitude,
      radius_meters: Math.max(10, Number(body.radius_meters) || DEFAULT_SITE.radius_meters),
      work_start_time: body.work_start_time || DEFAULT_SITE.work_start_time || '08:00',
      work_end_time: body.work_end_time || DEFAULT_SITE.work_end_time || '17:00',
      late_tolerance_minutes: Number.isFinite(Number(body.late_tolerance_minutes))
        ? Math.max(0, Number(body.late_tolerance_minutes))
        : 15,
      work_days: Array.isArray(body.work_days)
        ? body.work_days
        : DEFAULT_SITE.work_days,
      require_selfie: body.require_selfie ?? true,
      max_gps_accuracy: Math.max(5, Number(body.max_gps_accuracy) || 50),
      allow_overtime: body.allow_overtime ?? true,
      emergency_contact: body.emergency_contact ?? DEFAULT_SITE.emergency_contact,
      announcement: body.announcement ?? DEFAULT_SITE.announcement,
      is_active: true,
      updated_at: new Date().toISOString(),
    };

    if (isSupabaseConfigured()) {
      const auth = await requireAdminUser();
      if (!auth.ok) return auth.response;

      const supabase = await createPrivilegedOrSessionClient();
      if (supabase) {
        const { data, error } = await supabase
          .from('project_sites')
          .upsert(payload)
          .select('*')
          .single();

        if (error) {
          console.error('Update project_sites error:', error);
          return NextResponse.json({ error: error.message }, { status: 400 });
        }

        return NextResponse.json({ success: true, data });
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Pengaturan proyek disimpan (Mode Demo Lokal).',
      data: payload,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Gagal menyimpan pengaturan proyek';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export const POST = PATCH;
