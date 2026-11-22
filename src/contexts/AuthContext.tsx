'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { UserProfile } from '@/types/attendance';

interface AuthContextType {
  user: UserProfile | null;
  isLoading: boolean;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  isLoading: true,
  logout: async () => {},
  refreshProfile: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const fetchProfile = useCallback(async (userId: string, userEmail: string) => {
    try {
      const supabase = createClient();
      if (!supabase) return null;

      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        console.warn('Gagal mengambil profil user:', error);
        return null;
      }

      const isOwner = userEmail.toLowerCase() === 'felix@salim.bz';

      if (data) {
        // Otomatis jadikan felix@salim.bz sebagai Admin jika masih bertipe staff
        if (isOwner && data.role !== 'admin') {
          await supabase
            .from('profiles')
            .update({ role: 'admin', job_position: 'Project Director' })
            .eq('id', userId);

          return {
            ...data,
            role: 'admin',
            job_position: 'Project Director',
          } as UserProfile;
        }
        return data as UserProfile;
      }

      // Jika baris profile belum ada, buat profile baru
      const fallbackProfile: UserProfile = {
        id: userId,
        email: userEmail,
        full_name: isOwner ? 'Felix Salim (Project Director)' : userEmail.split('@')[0],
        role: isOwner ? 'admin' : 'staff',
        job_position: isOwner ? 'Project Director' : 'Staff Proyek',
        is_active: true,
        created_at: new Date().toISOString(),
      };

      await supabase.from('profiles').upsert(fallbackProfile);
      return fallbackProfile;
    } catch (err) {
      console.error('Error fetching profile:', err);
      return null;
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setIsLoading(false);
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setIsLoading(false);
      return;
    }

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.user) {
        const profile = await fetchProfile(session.user.id, session.user.email || '');
        if (profile) {
          setUser(profile);
        } else {
          setUser(null);
        }
      } else {
        setUser(null);
      }
    } catch (err) {
      console.error('Session error:', err);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, [fetchProfile]);

  useEffect(() => {
    let isMounted = true;

    async function initAuth() {
      if (!isSupabaseConfigured()) {
        if (isMounted) setIsLoading(false);
        return;
      }

      const supabase = createClient();
      if (!supabase) {
        if (isMounted) setIsLoading(false);
        return;
      }

      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!isMounted) return;

        if (session?.user) {
          const profile = await fetchProfile(session.user.id, session.user.email || '');
          if (isMounted) setUser(profile);
        } else {
          if (isMounted) setUser(null);
        }
      } catch (err) {
        console.error('Session error:', err);
        if (isMounted) setUser(null);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    void initAuth();

    const supabase = createClient();
    if (!supabase) return;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session?.user) {
        const profile = await fetchProfile(session.user.id, session.user.email || '');
        if (isMounted) setUser(profile);
      } else {
        if (isMounted) setUser(null);
      }
      if (isMounted) setIsLoading(false);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const logout = async () => {
    const supabase = createClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    router.push('/login');
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
