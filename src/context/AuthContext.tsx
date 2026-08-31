import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, type Profile, type UserRole } from '@/lib/supabase';
import { DEFAULT_ROLE_PERMISSIONS } from '@/lib/types';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  hasAccess: (resource: string) => boolean;
  isAdmin: boolean;
  isMagasinier: boolean;
  role: UserRole | null;
  permissions: string[];
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [permissions, setPermissions] = useState<string[]>([]);

  const fetchProfile = useCallback(async (userId: string) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      return;
    }
    const nextProfile = data as Profile | null;
    setProfile(nextProfile);

    if (!nextProfile) {
      setPermissions([]);
      return;
    }

    const { data: permissionRows, error: permissionsError } = await supabase
      .from('role_permissions')
      .select('resource')
      .eq('role', nextProfile.role);

    if (permissionsError) {
      setPermissions(DEFAULT_ROLE_PERMISSIONS[nextProfile.role] ?? []);
      return;
    }

    setPermissions((permissionRows ?? []).map((row) => row.resource));
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return;
      setSession(session);
      if (session?.user) {
        fetchProfile(session.user.id).finally(() => {
          if (mounted) setLoading(false);
        });
      } else {
        setLoading(false);
      }
    });

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, newSession) => {
        setSession(newSession);
        if (newSession?.user) {
          (async () => {
            await fetchProfile(newSession.user.id);
          })();
        } else {
          setProfile(null);
          setPermissions([]);
        }
      }
    );

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      try {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        return { error: error?.message ?? null };
      } catch {
        return { error: 'Erreur de connexion. Vérifiez votre réseau.' };
      }
    },
    []
  );

  const signOut = useCallback(async () => {
    try {
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
    setProfile(null);
    setSession(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (session?.user) {
      await fetchProfile(session.user.id);
    }
  }, [session, fetchProfile]);

  const hasAccess = useCallback(
    (resource: string) => {
      if (!profile || !profile.active) return false;
      return permissions.includes(resource);
    },
    [profile, permissions]
  );

  const value: AuthContextValue = {
    session,
    user: session?.user ?? null,
    profile,
    loading,
    signIn,
    signOut,
    refreshProfile,
    hasAccess,
    isAdmin: profile?.role === 'admin',
    isMagasinier: profile?.role === 'magasinier',
    role: profile?.role ?? null,
    permissions,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
