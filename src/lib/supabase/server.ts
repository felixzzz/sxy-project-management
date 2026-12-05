import { createServerClient } from '@supabase/ssr';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from './client';
import { UserProfile } from '@/types/attendance';

const SUPER_ADMIN_EMAIL = 'felix@salim.bz';

/**
 * Supabase Server Client menggunakan session cookie pengguna (Anon Key + RLS / Auth).
 * Gunakan ini untuk memvalidasi identitas pengguna via supabase.auth.getUser().
 */
export async function createServerSupabaseClient() {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Dipanggil dari Server Component; pembaruan sesi ditangani oleh src/proxy.ts
          }
        },
      },
    }
  );
}

/**
 * Supabase Admin Client menggunakan SUPABASE_SERVICE_ROLE_KEY (Bypass RLS).
 * WAJIB hanya dipanggil di server SETELAH identitas/role pemanggil terverifikasi.
 */
export function createAdminSupabaseClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return null;
  }

  return createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Client tulis database di Route Handler: pakai Service Role jika tersedia
 * (setelah otorisasi diverifikasi di route handler), atau fallback ke session client.
 */
export async function createPrivilegedOrSessionClient() {
  const adminClient = createAdminSupabaseClient();
  if (adminClient) return adminClient;
  return createServerSupabaseClient();
}

export interface AuthenticatedContext {
  userId: string;
  email: string;
  profile: UserProfile;
  isAdmin: boolean;
}

export async function getAuthenticatedContext(): Promise<AuthenticatedContext | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const sessionClient = await createServerSupabaseClient();
  if (!sessionClient) {
    return null;
  }

  const {
    data: { user },
    error,
  } = await sessionClient.auth.getUser();

  if (error || !user) {
    return null;
  }

  const email = (user.email || '').toLowerCase();
  const isOwner = email === SUPER_ADMIN_EMAIL;

  const dbClient = createAdminSupabaseClient() || sessionClient;
  const { data: existingProfile } = await dbClient
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (existingProfile) {
    // Pastikan Super Admin selalu memiliki role admin di database
    if (isOwner && existingProfile.role !== 'admin') {
      const adminClient = createAdminSupabaseClient();
      if (adminClient) {
        await adminClient
          .from('profiles')
          .update({ role: 'admin', job_position: 'Project Director', is_active: true })
          .eq('id', user.id);
      }
      existingProfile.role = 'admin';
      existingProfile.is_active = true;
    }

    const profile = existingProfile as UserProfile;
    return {
      userId: user.id,
      email,
      profile,
      isAdmin: isOwner || profile.role === 'admin',
    };
  }

  const fallbackProfile: UserProfile = {
    id: user.id,
    email: user.email || '',
    full_name: isOwner
      ? 'Felix Salim (Project Director)'
      : (user.user_metadata?.full_name as string) || email.split('@')[0] || 'Staff Proyek',
    role: isOwner ? 'admin' : ((user.user_metadata?.role as UserProfile['role']) || 'staff'),
    job_position: isOwner
      ? 'Project Director'
      : (user.user_metadata?.job_position as string) || 'Staff Proyek',
    is_active: true,
    created_at: new Date().toISOString(),
  };

  if (dbClient) {
    await dbClient.from('profiles').upsert(fallbackProfile);
  }

  return {
    userId: user.id,
    email,
    profile: fallbackProfile,
    isAdmin: isOwner || fallbackProfile.role === 'admin',
  };
}

export async function requireAuthenticatedUser(): Promise<
  | { ok: true; context: AuthenticatedContext }
  | { ok: false; response: NextResponse }
> {
  const context = await getAuthenticatedContext();
  if (!context) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Sesi login tidak ditemukan atau telah berakhir. Silakan login kembali.' },
        { status: 401 }
      ),
    };
  }

  if (context.profile.is_active === false && !context.isAdmin) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Akses Ditolak: Akun atas nama ${context.profile.full_name} sedang dinonaktifkan oleh Administrator proyek.`,
        },
        { status: 403 }
      ),
    };
  }

  return { ok: true, context };
}

export async function requireAdminUser(): Promise<
  | { ok: true; context: AuthenticatedContext }
  | { ok: false; response: NextResponse }
> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) {
    return auth;
  }

  if (!auth.context.isAdmin) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Akses Ditolak: Hanya Administrator proyek yang berwenang melakukan aksi ini.' },
        { status: 403 }
      ),
    };
  }

  return auth;
}
