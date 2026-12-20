import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setSessionExpiredHandler, tokenStore } from '../lib/api';

const AuthContext = createContext(null);
const USER_KEY = 'lv_user';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    if (!tokenStore.access) return null;
    try {
      return JSON.parse(localStorage.getItem(USER_KEY));
    } catch {
      return null;
    }
  });

  const saveSession = useCallback((data) => {
    tokenStore.set(data.accessToken, data.refreshToken);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    setUser(data.user);
  }, []);

  const clearSession = useCallback(() => {
    tokenStore.clear();
    localStorage.removeItem(USER_KEY);
    setUser(null);
  }, []);

  useEffect(() => setSessionExpiredHandler(clearSession), [clearSession]);

  const login = useCallback(async (email, password) => {
    saveSession(await api.post('/auth/login', { email, password }, { auth: false }));
  }, [saveSession]);

  /** Makes the account and emails a code. You're logged in after verifyEmail(). */
  const register = useCallback(
    (name, email, password) => api.post('/auth/register', { name, email, password }, { auth: false }),
    [],
  );

  const verifyEmail = useCallback(async (email, code) => {
    saveSession(await api.post('/auth/verify-email', { email, code }, { auth: false }));
  }, [saveSession]);

  // keep the saved profile fresh (role, phone, verified…) when the app opens
  useEffect(() => {
    if (!tokenStore.access) return;
    api.get('/auth/me').then(({ user: me }) => {
      localStorage.setItem(USER_KEY, JSON.stringify(me));
      setUser(me);
    }).catch(() => {});
  }, []);

  /** "Try the demo": a fresh private account full of sample links. */
  const startDemo = useCallback(async () => {
    saveSession(await api.post('/auth/demo', {}, { auth: false }));
  }, [saveSession]);

  /** After editing your profile: keep the saved copy in step. */
  const updateUser = useCallback((u) => {
    localStorage.setItem(USER_KEY, JSON.stringify(u));
    setUser(u);
  }, []);

  /** After deleting the account: forget everything on this device. */
  const forget = useCallback(() => clearSession(), [clearSession]);

  const logout = useCallback(() => {
    if (tokenStore.refresh) {
      api.post('/auth/logout', { refreshToken: tokenStore.refresh }, { auth: false }).catch(() => {});
    }
    clearSession();
  }, [clearSession]);

  const value = useMemo(
    () => ({ user, login, register, verifyEmail, logout, saveSession, updateUser, forget, startDemo }),
    [user, login, register, verifyEmail, logout, saveSession, updateUser, forget, startDemo],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
