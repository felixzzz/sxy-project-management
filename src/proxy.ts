import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const SUPER_ADMIN_EMAIL = 'felix@salim.bz';

function isSupabaseEnvReady(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(url && anonKey && url.startsWith('http') && anonKey.length > 10);
}

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  // Jika mode demo lokal tanpa kredensial Supabase, izinkan request berjalan
  if (!isSupabaseEnvReady()) {
    return supabaseResponse;
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isLoginRoute = pathname === '/login';
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');

  // 1. Belum login tapi mengakses halaman terproteksi -> arahkan ke /login
  if (!user && !isLoginRoute) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.search = '';
    return NextResponse.redirect(loginUrl);
  }

  // 2. Sudah login tapi membuka /login -> arahkan sesuai role (tanpa memicu redirect loop)
  if (user && isLoginRoute) {
    const email = (user.email || '').toLowerCase();
    let isAdmin = email === SUPER_ADMIN_EMAIL || user.user_metadata?.role === 'admin';
    let isInactive = false;

    if (!isAdmin) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('role, is_active')
        .eq('id', user.id)
        .maybeSingle();
      if (profile?.role === 'admin') isAdmin = true;
      if (profile?.is_active === false) isInactive = true;
    }

    const destUrl = request.nextUrl.clone();
    // Jika akun nonaktif, arahkan ke '/' yang memiliki tampilan status akun nonaktif + tombol logout
    destUrl.pathname = isInactive ? '/' : isAdmin ? '/admin' : '/';
    destUrl.search = '';
    return NextResponse.redirect(destUrl);
  }

  // 3. Proteksi halaman /admin di sisi server berdasarkan profil database
  if (user && isAdminRoute) {
    const email = (user.email || '').toLowerCase();
    if (email !== SUPER_ADMIN_EMAIL) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('role, is_active')
        .eq('id', user.id)
        .maybeSingle();

      // Jika nonaktif atau bukan admin, arahkan ke '/' (bukan '/login' agar tidak terjadi infinite redirect loop)
      const effectiveRole = profile?.role || user.user_metadata?.role;
      if (profile?.is_active === false || effectiveRole !== 'admin') {
        const homeUrl = request.nextUrl.clone();
        homeUrl.pathname = '/';
        homeUrl.search = '';
        return NextResponse.redirect(homeUrl);
      }
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Jalankan Proxy di semua route halaman kecuali:
     * - /api (memiliki proteksi JSON 401/403 sendiri)
     * - _next/static & _next/image
     * - file statis & PWA (manifest.json, sw.js, favicon, gambar publik)
     */
    '/((?!api|_next/static|_next/image|favicon\\.ico|manifest\\.json|sw\\.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
