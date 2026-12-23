'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ApiError, apiRequest, type MeResponse } from '@/lib/api';
import { getSupabaseBrowserClient } from '@/lib/supabase';

const TOKEN_STORAGE_KEY = 'agriloop.demo_token';
const CONTEXT_STORAGE_KEY = 'agriloop.acting_org_id';

interface AuthContextValue {
  token: string | null;
  me: MeResponse | null;
  actingOrganizationId: string | null;
  loading: boolean;
  error: string | null;
  isDemoAuthEnabled: boolean;
  refreshMe: (overrideToken?: string | null, overrideOrgId?: string | null) => Promise<void>;
  signInWithDemoEmail: (email: string) => Promise<void>;
  signInWithEmailPassword: (email: string, password: string) => Promise<void>;
  signUpWithEmailPassword: (
    email: string,
    password: string,
    fullName: string,
    nextPath?: string,
  ) => Promise<{ needsVerification: boolean }>;
  signInWithGoogle: (nextPath?: string) => Promise<void>;
  setActingOrganizationId: (orgId: string | null) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const isDemoAuthEnabled = process.env.NEXT_PUBLIC_DEMO_AUTH_ENABLED === 'true';

  const [token, setToken] = useState<string | null>(null);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [actingOrganizationId, setActingOrgIdState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const clearPrivateState = useCallback(() => {
    setMe(null);
    setError(null);
  }, []);

  const refreshMe = useCallback(
    async (overrideToken?: string | null, overrideOrgId?: string | null) => {
      const activeToken = overrideToken === undefined ? token : overrideToken;
      const activeOrgId =
        overrideOrgId === undefined ? actingOrganizationId : overrideOrgId;

      if (!activeToken) {
        clearPrivateState();
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const data = await apiRequest<MeResponse>('/me', {
          token: activeToken,
          actingOrganizationId: activeOrgId,
        });
        setMe(data);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setToken(null);
          setActingOrgIdState(null);
          if (typeof window !== 'undefined') {
            window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
            window.sessionStorage.removeItem(CONTEXT_STORAGE_KEY);
          }
          clearPrivateState();
        } else if (err instanceof ApiError && err.status === 403 && activeOrgId) {
          // Membership revoked or invalid context — fall back cleanly to Personal.
          setActingOrgIdState(null);
          if (typeof window !== 'undefined') {
            window.sessionStorage.removeItem(CONTEXT_STORAGE_KEY);
          }
          setError('Your previous organization context is no longer active. Returned to Personal.');
          try {
            const personal = await apiRequest<MeResponse>('/me', {
              token: activeToken,
              actingOrganizationId: null,
            });
            setMe(personal);
          } catch {
            clearPrivateState();
          }
        } else {
          setError(err instanceof Error ? err.message : 'Unable to reach the AgriLoop API.');
        }
      } finally {
        setLoading(false);
      }
    },
    [token, actingOrganizationId, clearPrivateState],
  );

  // Hydrate initial session from Supabase Auth or sessionStorage demo token.
  useEffect(() => {
    let active = true;
    async function hydrate() {
      const supabase = getSupabaseBrowserClient();
      const storedOrg =
        typeof window !== 'undefined'
          ? window.sessionStorage.getItem(CONTEXT_STORAGE_KEY)
          : null;

      if (storedOrg) {
        setActingOrgIdState(storedOrg);
      }

      if (supabase) {
        const { data } = await supabase.auth.getSession();
        const sessionToken = data.session?.access_token ?? null;
        if (sessionToken && active) {
          setToken(sessionToken);
          await refreshMe(sessionToken, storedOrg);
          return;
        }
      }

      const demoToken =
        typeof window !== 'undefined'
          ? window.sessionStorage.getItem(TOKEN_STORAGE_KEY)
          : null;
      if (demoToken && active) {
        setToken(demoToken);
        await refreshMe(demoToken, storedOrg);
        return;
      }

      if (active) {
        setLoading(false);
      }
    }
    void hydrate();

    const supabase = getSupabaseBrowserClient();
    const subscription = supabase
      ? supabase.auth.onAuthStateChange((_event, session) => {
          const nextToken = session?.access_token ?? null;
          setToken(nextToken);
          if (!nextToken) {
            clearPrivateState();
            setActingOrgIdState(null);
            if (typeof window !== 'undefined') {
              window.sessionStorage.removeItem(CONTEXT_STORAGE_KEY);
            }
          } else {
            void refreshMe(nextToken, null);
          }
        }).data.subscription
      : null;

    return () => {
      active = false;
      subscription?.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signInWithDemoEmail = useCallback(
    async (email: string) => {
      clearPrivateState();
      setActingOrgIdState(null);
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem(CONTEXT_STORAGE_KEY);
      }

      const res = await apiRequest<{ accessToken: string }>('/auth/demo-token', {
        method: 'POST',
        body: { email },
      });
      setToken(res.accessToken);
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem(TOKEN_STORAGE_KEY, res.accessToken);
      }
      await refreshMe(res.accessToken, null);
    },
    [clearPrivateState, refreshMe],
  );

  const signInWithEmailPassword = useCallback(
    async (email: string, password: string) => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        throw new Error(
          'Supabase Auth is not configured in this environment. Use the Demo Persona Switcher below or configure NEXT_PUBLIC_SUPABASE_URL.',
        );
      }
      const { data, error: authErr } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (authErr || !data.session) {
        throw new Error(authErr?.message ?? 'Sign-in failed.');
      }
      setToken(data.session.access_token);
      setActingOrgIdState(null);
      await refreshMe(data.session.access_token, null);
    },
    [refreshMe],
  );

  const signUpWithEmailPassword = useCallback(
    async (email: string, password: string, fullName: string, nextPath = '/account') => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        throw new Error(
          'Supabase Auth is not configured in this environment. Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.',
        );
      }
      const redirectTo =
        typeof window !== 'undefined'
          ? `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`
          : undefined;
      const { data, error: authErr } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName },
          emailRedirectTo: redirectTo,
        },
      });
      if (authErr) {
        throw new Error(authErr.message);
      }
      return { needsVerification: !data.session };
    },
    [],
  );

  const signInWithGoogle = useCallback(async (nextPath = '/account') => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      throw new Error(
        'Google sign-in requires Supabase Auth configuration (NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY).',
      );
    }
    const redirectTo =
      typeof window !== 'undefined'
        ? `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`
        : undefined;
    const { error: oauthErr } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });
    if (oauthErr) {
      throw new Error(oauthErr.message);
    }
  }, []);

  const setActingOrganizationId = useCallback(
    (orgId: string | null) => {
      clearPrivateState();
      setActingOrgIdState(orgId);
      if (typeof window !== 'undefined') {
        if (orgId) {
          window.sessionStorage.setItem(CONTEXT_STORAGE_KEY, orgId);
        } else {
          window.sessionStorage.removeItem(CONTEXT_STORAGE_KEY);
        }
      }
      if (token) {
        void refreshMe(token, orgId);
      }
    },
    [clearPrivateState, refreshMe, token],
  );

  const signOut = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setToken(null);
    setActingOrgIdState(null);
    clearPrivateState();
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      window.sessionStorage.removeItem(CONTEXT_STORAGE_KEY);
    }
  }, [clearPrivateState]);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      me,
      actingOrganizationId,
      loading,
      error,
      isDemoAuthEnabled,
      refreshMe,
      signInWithDemoEmail,
      signInWithEmailPassword,
      signUpWithEmailPassword,
      signInWithGoogle,
      setActingOrganizationId,
      signOut,
    }),
    [
      token,
      me,
      actingOrganizationId,
      loading,
      error,
      isDemoAuthEnabled,
      refreshMe,
      signInWithDemoEmail,
      signInWithEmailPassword,
      signUpWithEmailPassword,
      signInWithGoogle,
      setActingOrganizationId,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
