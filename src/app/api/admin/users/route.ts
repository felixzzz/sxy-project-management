import { NextRequest, NextResponse } from 'next/server';
import {
  createAdminSupabaseClient,
  requireAdminUser,
} from '@/lib/supabase/server';

const SUPER_ADMIN_EMAIL = 'felix@salim.bz';

function getRequiredAdminClient() {
  const client = createAdminSupabaseClient();
  if (!client) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY belum dipasang di file .env.local. Buka Dashboard Supabase > Project Settings > API > Project API keys (service_role secret) untuk mengaktifkan fitur manajemen staff.'
    );
  }
  return client;
}

// GET: Ambil daftar seluruh staff beserta statusnya (Khusus Admin)
export async function GET() {
  try {
    const auth = await requireAdminUser();
    if (!auth.ok) return auth.response;

    const supabaseAdmin = getRequiredAdminClient();
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true, data });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Terjadi kegagalan server';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

// POST: Buat akun staff / mandor / admin baru (Khusus Admin)
export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminUser();
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const { email, password, fullName, role, jobPosition, phoneNumber } = body;

    if (!email || !password || !fullName) {
      return NextResponse.json(
        { error: 'Email, password, dan nama lengkap wajib diisi.' },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: 'Kata sandi minimal 6 karakter.' },
        { status: 400 }
      );
    }

    const allowedRoles = ['staff', 'mandor', 'admin'];
    const cleanRole = allowedRoles.includes(role) ? role : 'staff';
    const cleanEmail = String(email).trim().toLowerCase();

    const supabaseAdmin = getRequiredAdminClient();

    // 1. Buat User di Supabase Auth
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: cleanEmail,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName.trim(),
        role: cleanRole,
        job_position: jobPosition || 'Staff Proyek',
      },
    });

    if (authError) {
      return NextResponse.json({ error: authError.message }, { status: 400 });
    }

    const userId = authData.user.id;

    // 2. Simpan profil di public.profiles
    const { data: profileData, error: profileError } = await supabaseAdmin
      .from('profiles')
      .upsert({
        id: userId,
        email: cleanEmail,
        full_name: fullName.trim(),
        role: cleanRole,
        job_position: jobPosition || 'Staff Proyek',
        phone_number: phoneNumber || null,
        is_active: true,
      })
      .select('*')
      .single();

    if (profileError) {
      console.warn('Profile upsert warning:', profileError);
    }

    return NextResponse.json({
      success: true,
      message: `Akun untuk ${fullName} berhasil dibuat.`,
      user: profileData || authData.user,
    });
  } catch (err: unknown) {
    console.error('Create User Error:', err);
    const msg = err instanceof Error ? err.message : 'Terjadi kegagalan server';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

// PATCH / PUT: Perbarui data profil staf, role, jabatan, status aktif/nonaktif, atau reset password (Khusus Admin)
export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireAdminUser();
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const id = body.id || body.userId;
    const { fullName, role, jobPosition, phoneNumber, isActive, password } = body;

    if (!id) {
      return NextResponse.json({ error: 'ID staff wajib disertakan.' }, { status: 400 });
    }

    const supabaseAdmin = getRequiredAdminClient();

    // Pastikan akun utama admin felix@salim.bz tidak bisa dinonaktifkan atau diturunkan role-nya
    const { data: existingProfile } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (existingProfile?.email?.toLowerCase() === SUPER_ADMIN_EMAIL) {
      if (isActive === false) {
        return NextResponse.json(
          { error: 'Akun Super Admin utama tidak dapat dinonaktifkan.' },
          { status: 400 }
        );
      }
      if (role !== undefined && role !== 'admin') {
        return NextResponse.json(
          { error: 'Role Super Admin utama tidak dapat diturunkan.' },
          { status: 400 }
        );
      }
    }

    // 1. Siapkan update profil
    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (fullName !== undefined) updates.full_name = String(fullName).trim();
    if (role !== undefined && ['staff', 'mandor', 'admin'].includes(role)) {
      updates.role = role;
    }
    if (jobPosition !== undefined) updates.job_position = jobPosition;
    if (phoneNumber !== undefined) updates.phone_number = phoneNumber || null;
    if (isActive !== undefined) updates.is_active = Boolean(isActive);

    const { data: updatedProfile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (profileError) {
      return NextResponse.json({ error: profileError.message }, { status: 400 });
    }

    // 2. Perbarui Auth jika ada perubahan password atau user metadata
    const authUpdates: Record<string, unknown> = {};
    if (password && password.trim().length > 0) {
      if (password.trim().length < 6) {
        return NextResponse.json({ error: 'Kata sandi minimal 6 karakter.' }, { status: 400 });
      }
      authUpdates.password = password.trim();
    }
    if (fullName || role || jobPosition) {
      authUpdates.user_metadata = {
        full_name: fullName || existingProfile?.full_name,
        role: updates.role || existingProfile?.role,
        job_position: jobPosition || existingProfile?.job_position,
      };
    }

    if (Object.keys(authUpdates).length > 0) {
      const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(id, authUpdates);
      if (authError) {
        console.warn('Update Auth user warning:', authError);
      }
    }

    return NextResponse.json({
      success: true,
      message: `Data staff ${updatedProfile.full_name} berhasil diperbarui.`,
      user: updatedProfile,
    });
  } catch (err: unknown) {
    console.error('Update User Error:', err);
    const msg = err instanceof Error ? err.message : 'Terjadi kegagalan server';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

// Alias PUT ke PATCH agar support kedua HTTP method
export const PUT = PATCH;

// DELETE: Hapus akun staff secara permanen (Khusus Admin)
export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireAdminUser();
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(req.url);
    let id = searchParams.get('id') || searchParams.get('userId');

    if (!id) {
      try {
        const body = await req.json();
        id = body?.id || body?.userId;
      } catch {
        // Body mungkin kosong jika dikirim melalui URL
      }
    }

    if (!id) {
      return NextResponse.json({ error: 'Parameter id wajib ada.' }, { status: 400 });
    }

    if (id === auth.context.userId) {
      return NextResponse.json(
        { error: 'Anda tidak dapat menghapus akun yang sedang Anda gunakan sendiri.' },
        { status: 400 }
      );
    }

    const supabaseAdmin = getRequiredAdminClient();

    const { data: existingProfile } = await supabaseAdmin
      .from('profiles')
      .select('email')
      .eq('id', id)
      .maybeSingle();

    if (existingProfile?.email?.toLowerCase() === SUPER_ADMIN_EMAIL) {
      return NextResponse.json(
        { error: 'Akun Super Admin utama tidak dapat dihapus.' },
        { status: 400 }
      );
    }

    // Hapus dari Auth
    const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(id);
    if (authError) {
      console.warn('Delete auth user warning:', authError);
    }

    // Hapus dari Profiles
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .delete()
      .eq('id', id);

    if (profileError) {
      return NextResponse.json({ error: profileError.message }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      message: 'Akun staff berhasil dihapus dari sistem.',
    });
  } catch (err: unknown) {
    console.error('Delete User Error:', err);
    const msg = err instanceof Error ? err.message : 'Terjadi kegagalan server';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
