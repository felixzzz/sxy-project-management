import { NextRequest, NextResponse } from 'next/server';
import { calculateDistanceHaversine } from '@/lib/geo/haversine';
import { DEFAULT_SITE, MOCK_USERS } from '@/lib/mock-data';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/client';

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

    // 1. Validasi Kelengkapan Parameter
    if (!action || !userId || latitude === undefined || longitude === undefined || !photoBase64) {
      return NextResponse.json(
        { error: 'Parameter tidak lengkap: action, userId, latitude, longitude, dan foto wajib ada.' },
        { status: 400 }
      );
    }

    // 2. Sanitasi UUID agar selalu kompatibel dengan tipe UUID Postgres
    const isValidUUID = (id?: string) =>
      Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

    const safeSiteId = isValidUUID(siteId)
      ? siteId
      : '11111111-1111-1111-1111-111111111111';

    const safeUserId = isValidUUID(userId)
      ? userId
      : '00000000-0000-0000-0000-000000000001';

    // Ambil Data Site Terkini dari Database atau Fallback DEFAULT_SITE
    let site = DEFAULT_SITE;
    let supabase = null;

    if (isSupabaseConfigured()) {
      supabase = await createServerSupabaseClient();
      if (supabase) {
        // Cek status keaktifan akun pengguna
        const { data: userProfile } = await supabase
          .from('profiles')
          .select('is_active, full_name')
          .eq('id', safeUserId)
          .maybeSingle();

        if (userProfile && userProfile.is_active === false) {
          return NextResponse.json(
            {
              error: `Absensi Ditolak: Akun atas nama ${userProfile.full_name || 'pengguna'} sedang dinonaktifkan oleh Administrator proyek.`,
            },
            { status: 403 }
          );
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
          site = dbSite;
        }
      }
    }

    // 3. SERVER-SIDE GEOFENCE VALIDATION (Wajib dihitung ulang di server demi keamanan)
    const verifiedDistanceMeters = calculateDistanceHaversine(
      latitude,
      longitude,
      site.latitude,
      site.longitude
    );

    const isWithinGeofence = verifiedDistanceMeters <= site.radius_meters;

    if (!isWithinGeofence) {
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

    // 4. Simpan ke Supabase jika terkonfigurasi
    if (supabase) {
      // Pastikan record project_site terdaftar di database
      try {
        await supabase.from('project_sites').upsert({
          id: safeSiteId,
          name: site.name,
          address: site.address,
          latitude: site.latitude,
          longitude: site.longitude,
          radius_meters: site.radius_meters,
          is_active: true,
        });
      } catch (err) {
        console.warn('Upsert project_site error:', err);
      }

        // Upload foto ke Supabase Storage (attendance-photos)
        let photoUrl = photoBase64;
        try {
          const photoBuffer = Buffer.from(
            photoBase64.replace(/^data:image\/\w+;base64,/, ''),
            'base64'
          );
          const fileName = `${safeUserId}/${action}-${Date.now()}.jpg`;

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
            console.warn('Storage upload error:', uploadError);
          }
        } catch (err) {
          console.warn('Photo storage processing error:', err);
        }

        if (action === 'check_in') {
          const { data, error } = await supabase
            .from('attendances')
            .insert({
              user_id: safeUserId,
              site_id: safeSiteId,
              check_in_time: new Date().toISOString(),
              check_in_lat: latitude,
              check_in_lng: longitude,
              check_in_accuracy: accuracy || null,
              check_in_distance_meters: verifiedDistanceMeters,
              check_in_photo_url: photoUrl,
              status: 'present',
              is_within_geofence: true,
              notes: notes || null,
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
            .select('id')
            .eq('user_id', safeUserId)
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

          const { data, error } = await supabase
            .from('attendances')
            .update({
              check_out_time: new Date().toISOString(),
              check_out_lat: latitude,
              check_out_lng: longitude,
              check_out_accuracy: accuracy || null,
              check_out_distance_meters: verifiedDistanceMeters,
              check_out_photo_url: photoUrl,
              notes: notes || null,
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

    // 5. Fallback Mock Response (Saat user belum memasukkan API keys Supabase di .env.local)
    const isCheckout = action === 'check_out';
    const newRecord = {
      id: `att-${Date.now()}`,
      user_id: userId,
      user: MOCK_USERS.find((u) => u.id === userId) || MOCK_USERS[0],
      site_id: site.id,
      site: site,
      check_in_time: isCheckout
        ? new Date(Date.now() - 8 * 3600000).toISOString()
        : new Date().toISOString(),
      check_in_lat: latitude,
      check_in_lng: longitude,
      check_in_accuracy: accuracy,
      check_in_distance_meters: verifiedDistanceMeters,
      check_in_photo_url: isCheckout
        ? 'https://images.unsplash.com/photo-1541888946425-d0fbb1861593?w=500&auto=format&fit=crop&q=80'
        : photoBase64,
      check_out_time: isCheckout ? new Date().toISOString() : undefined,
      check_out_lat: isCheckout ? latitude : undefined,
      check_out_lng: isCheckout ? longitude : undefined,
      check_out_distance_meters: isCheckout ? verifiedDistanceMeters : undefined,
      check_out_photo_url: isCheckout ? photoBase64 : undefined,
      status: 'present',
      is_within_geofence: true,
      notes,
      created_at: new Date().toISOString(),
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
