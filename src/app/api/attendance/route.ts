import { NextRequest, NextResponse } from 'next/server';
import { calculateDistanceHaversine, isGpsAccuracyAcceptable } from '@/lib/geo/haversine';
import { DEFAULT_SITE, MOCK_USERS } from '@/lib/mock-data';
import {
  createPrivilegedOrSessionClient,
  requireAuthenticatedUser,
} from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import {
  determineCheckInStatus,
  determineCheckOutStatus,
  formatTimeID,
  getWIBDayBoundsISO,
  getWIBParts,
} from '@/lib/utils';
import { AttendanceStatus } from '@/types/attendance';

const isValidUUID = (id?: string) =>
  Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      action, // 'check_in' | 'check_out'
      userId,
      siteId,
      latitude,
      longitude,
      accuracy,
      photoBase64,
      notes,
    } = body;

    if (action !== 'check_in' && action !== 'check_out') {
      return NextResponse.json(
        { error: 'Parameter action tidak valid (harus check_in atau check_out).' },
        { status: 400 }
      );
    }

    const latNum = Number(latitude);
    const lngNum = Number(longitude);
    const accNum = accuracy !== null && accuracy !== undefined ? Number(accuracy) : null;

    if (
      latitude === undefined ||
      longitude === undefined ||
      !Number.isFinite(latNum) ||
      !Number.isFinite(lngNum) ||
      latNum < -90 ||
      latNum > 90 ||
      lngNum < -180 ||
      lngNum > 180
    ) {
      return NextResponse.json(
        { error: 'Koordinat GPS (latitude/longitude) wajib ada dan harus valid.' },
        { status: 400 }
      );
    }

    let site = DEFAULT_SITE;
    let verifiedUserId = isValidUUID(userId) ? userId : '00000000-0000-0000-0000-000000000001';
    let supabase = null;

    // 1. Autentikasi Sesi & Ambil Konfigurasi Site Aktif jika Supabase terpasang
    if (isSupabaseConfigured()) {
      const auth = await requireAuthenticatedUser();
      if (!auth.ok) {
        return auth.response;
      }

      // Cegah spoofing userId: staf hanya bisa absen untuk akunnya sendiri (kecuali Admin)
      verifiedUserId =
        auth.context.isAdmin && isValidUUID(userId) ? userId : auth.context.userId;

      supabase = await createPrivilegedOrSessionClient();
      if (supabase) {
        // Jika admin melakukan aksi atas nama user lain, pastikan user target aktif
        if (verifiedUserId !== auth.context.userId) {
          const { data: targetProfile } = await supabase
            .from('profiles')
            .select('is_active, full_name')
            .eq('id', verifiedUserId)
            .maybeSingle();

          if (targetProfile && targetProfile.is_active === false) {
            return NextResponse.json(
              {
                error: `Absensi Ditolak: Akun atas nama ${targetProfile.full_name || 'pengguna'} sedang dinonaktifkan.`,
              },
              { status: 403 }
            );
          }
        }

        // Ambil konfigurasi site aktif terkini
        const { data: dbSite } = await supabase
          .from('project_sites')
          .select('*')
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (dbSite) {
          site = { ...DEFAULT_SITE, ...dbSite };
        }
      }
    }

    const safeSiteId = isValidUUID(site.id)
      ? site.id
      : isValidUUID(siteId)
      ? siteId
      : '11111111-1111-1111-1111-111111111111';

    // 2. Validasi Kebijakan Foto Selfie (require_selfie)
    const requireSelfie = site.require_selfie !== false;
    if (requireSelfie && !photoBase64) {
      return NextResponse.json(
        { error: 'Foto selfie langsung wajib dilampirkan sesuai kebijakan keamanan proyek.' },
        { status: 400 }
      );
    }

    // 3. Validasi Batas Akurasi Sinyal GPS (max_gps_accuracy)
    const maxGpsAccuracy = site.max_gps_accuracy || 100;
    if (accNum !== null && !isGpsAccuracyAcceptable(accNum, maxGpsAccuracy)) {
      return NextResponse.json(
        {
          error: `Absensi Ditolak: Sinyal GPS kurang akurat (±${Math.round(
            accNum
          )}m). Tunggu beberapa detik di ruang terbuka hingga akurasi minimal ±${maxGpsAccuracy}m.`,
        },
        { status: 403 }
      );
    }

    // 4. SERVER-SIDE GEOFENCE VALIDATION (Wajib dihitung ulang di server)
    const verifiedDistanceMeters = calculateDistanceHaversine(
      latNum,
      lngNum,
      site.latitude,
      site.longitude
    );

    if (verifiedDistanceMeters > site.radius_meters) {
      return NextResponse.json(
        {
          error: `Absensi Ditolak: Anda berada di luar radius area ${site.name}. Jarak Anda: ${Math.round(
            verifiedDistanceMeters
          )} meter (Batas toleransi maksimal: ${site.radius_meters} meter).`,
          verifiedDistanceMeters,
          allowedRadiusMeters: site.radius_meters,
        },
        { status: 403 }
      );
    }

    const now = new Date();
    const nowISO = now.toISOString();

    // 5. Validasi Hari Kerja Operasional saat Check-In (jika lembur dinonaktifkan)
    if (action === 'check_in' && Array.isArray(site.work_days) && site.work_days.length > 0) {
      const { dayNameID } = getWIBParts(now);
      if (!site.work_days.includes(dayNameID) && site.allow_overtime === false) {
        return NextResponse.json(
          {
            error: `Absensi Ditolak: Hari ${dayNameID} bukan hari kerja operasional proyek ${site.name}.`,
          },
          { status: 403 }
        );
      }
    }

    const calculatedCheckInStatus = determineCheckInStatus(
      now,
      site.work_start_time || '08:00',
      site.late_tolerance_minutes ?? 15
    );

    // 6. Simpan ke Supabase jika terkonfigurasi
    if (supabase) {
      // Cegah double check-in pada hari kalender WIB yang sama
      if (action === 'check_in') {
        const { startISO, endISO } = getWIBDayBoundsISO();
        const { data: existingToday } = await supabase
          .from('attendances')
          .select('id, check_in_time')
          .eq('user_id', verifiedUserId)
          .gte('check_in_time', startISO)
          .lte('check_in_time', endISO)
          .order('check_in_time', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (existingToday) {
          return NextResponse.json(
            {
              error: `Anda sudah melakukan absensi masuk hari ini pada pukul ${formatTimeID(
                existingToday.check_in_time
              )} WIB.`,
            },
            { status: 409 }
          );
        }
      }

      // Upload foto ke Supabase Storage (attendance-photos) jika foto dikirim
      let photoUrl = '';
      if (photoBase64 && typeof photoBase64 === 'string') {
        if (photoBase64.startsWith('http://') || photoBase64.startsWith('https://')) {
          photoUrl = photoBase64;
        } else {
          try {
            const base64Clean = photoBase64.replace(/^data:image\/\w+;base64,/, '');
            const photoBuffer = Buffer.from(base64Clean, 'base64');
            const fileName = `${verifiedUserId}/${action}-${Date.now()}.jpg`;

            const { error: uploadError } = await supabase.storage
              .from('attendance-photos')
              .upload(fileName, photoBuffer, {
                contentType: 'image/jpeg',
                upsert: true,
              });

            if (!uploadError) {
              const { data: publicUrlData } = supabase.storage
                .from('attendance-photos')
                .getPublicUrl(fileName);
              if (publicUrlData?.publicUrl) {
                photoUrl = publicUrlData.publicUrl;
              }
            } else {
              console.error('Attendance storage upload error:', uploadError);
              return NextResponse.json(
                {
                  error: `Gagal mengunggah foto absensi ke Storage: ${uploadError.message}. Pastikan bucket 'attendance-photos' sudah aktif.`,
                },
                { status: 500 }
              );
            }
          } catch (err) {
            console.error('Photo storage processing error:', err);
            return NextResponse.json(
              { error: 'Gagal memproses file foto selfie absensi.' },
              { status: 400 }
            );
          }
        }
      }

      if (action === 'check_in') {
        const { data, error } = await supabase
          .from('attendances')
          .insert({
            user_id: verifiedUserId,
            site_id: safeSiteId,
            check_in_time: nowISO,
            check_in_lat: latNum,
            check_in_lng: lngNum,
            check_in_accuracy: accNum,
            check_in_distance_meters: verifiedDistanceMeters,
            check_in_photo_url: photoUrl,
            status: calculatedCheckInStatus,
            is_within_geofence: true,
            notes: notes ? String(notes).trim() : null,
          })
          .select('*')
          .single();

        if (error) {
          console.error('Supabase attendances insert error:', error);
          return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ success: true, data });
      } else {
        // Check-out: Ambil 1 record absensi masuk terbaru yang belum memiliki check_out_time
        const { data: openRecord, error: findError } = await supabase
          .from('attendances')
          .select('id, status, notes')
          .eq('user_id', verifiedUserId)
          .is('check_out_time', null)
          .order('check_in_time', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (findError) {
          console.error('Supabase attendances find open record error:', findError);
          return NextResponse.json({ error: findError.message }, { status: 500 });
        }

        if (!openRecord) {
          return NextResponse.json(
            { error: 'Data absensi masuk yang belum pulang tidak ditemukan.' },
            { status: 404 }
          );
        }

        const nextStatus = determineCheckOutStatus(
          (openRecord.status as AttendanceStatus) || 'present',
          now,
          site.work_end_time || '17:00',
          site.allow_overtime !== false
        );

        const trimmedNote = notes ? String(notes).trim() : '';
        const combinedNotes =
          openRecord.notes && trimmedNote
            ? `${openRecord.notes} | Pulang: ${trimmedNote}`
            : trimmedNote || openRecord.notes || null;

        const { data, error } = await supabase
          .from('attendances')
          .update({
            check_out_time: nowISO,
            check_out_lat: latNum,
            check_out_lng: lngNum,
            check_out_accuracy: accNum,
            check_out_distance_meters: verifiedDistanceMeters,
            check_out_photo_url: photoUrl || null,
            status: nextStatus,
            notes: combinedNotes,
          })
          .eq('id', openRecord.id)
          .select('*')
          .maybeSingle();

        if (error) {
          console.error('Supabase attendances check-out update error:', error);
          return NextResponse.json({ error: error.message }, { status: 500 });
        }

        if (!data) {
          return NextResponse.json(
            { error: 'Gagal memperbarui data absensi pulang.' },
            { status: 404 }
          );
        }

        return NextResponse.json({ success: true, data });
      }
    }

    // 7. Fallback Mock Response (Saat user belum memasukkan API keys Supabase di .env.local)
    const isCheckout = action === 'check_out';
    const finalStatus: AttendanceStatus = isCheckout
      ? determineCheckOutStatus('present', now, site.work_end_time || '17:00', site.allow_overtime !== false)
      : calculatedCheckInStatus;

    const newRecord = {
      id: `att-${Date.now()}`,
      user_id: verifiedUserId,
      user: MOCK_USERS.find((u) => u.id === userId) || MOCK_USERS[0],
      site_id: site.id,
      site: site,
      check_in_time: isCheckout
        ? new Date(Date.now() - 8 * 3600000).toISOString()
        : nowISO,
      check_in_lat: latNum,
      check_in_lng: lngNum,
      check_in_accuracy: accNum ?? undefined,
      check_in_distance_meters: verifiedDistanceMeters,
      check_in_photo_url: isCheckout
        ? 'https://images.unsplash.com/photo-1541888946425-d0fbb1861593?w=500&auto=format&fit=crop&q=80'
        : photoBase64 || '',
      check_out_time: isCheckout ? nowISO : undefined,
      check_out_lat: isCheckout ? latNum : undefined,
      check_out_lng: isCheckout ? lngNum : undefined,
      check_out_distance_meters: isCheckout ? verifiedDistanceMeters : undefined,
      check_out_photo_url: isCheckout ? photoBase64 : undefined,
      status: finalStatus,
      is_within_geofence: true,
      notes,
      created_at: nowISO,
    };

    return NextResponse.json({
      success: true,
      message: 'Absensi berhasil disimpan (Mock / Demo Mode)',
      data: newRecord,
    });
  } catch (error: unknown) {
    console.error('Attendance API Error:', error);
    const message = error instanceof Error ? error.message : 'Terjadi kegagalan server';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
