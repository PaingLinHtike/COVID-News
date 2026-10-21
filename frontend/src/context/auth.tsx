import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { api } from '@/services/api';
import { authenticate, currentUser, type AuthUser } from '@/services/auth-api';
import { ApiError } from '@/services/http-client';
import { sessionStorage } from '@/services/session-storage';

type AuthContextValue = {
  user: AuthUser | null; loading: boolean; restoreError: string | null; notice: string | null;
  retry: () => void;
  login: (email: string, password: string, remember: boolean) => Promise<void>;
  register: (name: string, email: string, password: string, confirmation: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateUser: (user: AuthUser) => void;
};
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const epoch = useRef(0);
  const busy = useRef(false);

  const expire = useCallback((message = 'Your session has expired. Please sign in again.') => {
    epoch.current += 1;
    api.setSession(null);
    setUser(null);
    setNotice(message);
    void sessionStorage.clear().catch(() => setNotice('Session expired. Saved credentials could not be cleared; retry signing out.'));
  }, []);

  const restore = useCallback(async () => {
    const version = ++epoch.current;
    try {
      const token = await sessionStorage.read();
      if (version !== epoch.current) return;
      if (token) {
        api.setSession(token, expire);
        const account = await currentUser();
        if (version === epoch.current) setUser(account);
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        expire(error.message);
      } else if (version === epoch.current) {
        setRestoreError(error instanceof Error ? error.message : 'Unable to restore your session. Please retry.');
      }
    } finally { setLoading(false); }
  }, [expire]);

  useEffect(() => {
    // Bootstrap asynchronously, and ignore a mount cancelled by Strict Mode.
    let active = true;
    void Promise.resolve().then(() => { if (active) return restore(); });
    return () => { active = false; epoch.current += 1; api.setSession(null); };
  }, [restore]);

  async function signIn(mode: 'login' | 'register', fields: Record<string, unknown>, remember: boolean) {
    if (busy.current) return;
    busy.current = true;
    try {
      const result = await authenticate(mode, fields);
      try {
        if (remember) await sessionStorage.save(result.token);
        else await sessionStorage.clear();
      } catch {
        // Do not silently claim that "Keep me signed in" succeeded.
        api.setSession(result.token);
        await api.request('/auth/logout', { method: 'POST' }).catch(() => undefined);
        api.setSession(null);
        throw new Error('Could not save the session securely. Please retry.');
      }
      api.setSession(result.token, expire);
      setNotice(null); setRestoreError(null); setUser(result.user);
    } finally { busy.current = false; }
  }

  async function signOut() {
    epoch.current += 1;
    // Clear persistent credentials first; a storage failure must be visible.
    await sessionStorage.clear();
    try {
      await api.request('/auth/logout', { method: 'POST' }, 8_000);
      setNotice(null);
    } catch {
      setNotice('Signed out on this device. The server could not confirm revocation; the old token will expire automatically.');
    } finally {
      api.setSession(null); setUser(null); setRestoreError(null); setLoading(false);
    }
  }

  return <AuthContext.Provider value={{ user, loading, restoreError, notice, retry: () => { setLoading(true); setRestoreError(null); void restore(); },
    login: (email, password, remember) => signIn('login', { email: email.trim().toLowerCase(), password, remember }, remember),
    register: (name, email, password, confirmation) => signIn('register', { name: name.trim(), email: email.trim().toLowerCase(), password, password_confirmation: confirmation, remember: true }, true),
    signOut, updateUser: (next) => setUser((current) => current?.id === next.id ? next : current),
  }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('AuthProvider is required');
  return context;
}
