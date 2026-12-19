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

  const register = useCallback(async (name, email, password) => {
    saveSession(await api.post('/auth/register', { name, email, password }, { auth: false }));
  }, [saveSession]);

  const logout = useCallback(() => {
    if (tokenStore.refresh) {
      api.post('/auth/logout', { refreshToken: tokenStore.refresh }, { auth: false }).catch(() => {});
    }
    clearSession();
  }, [clearSession]);

  const value = useMemo(() => ({ user, login, register, logout }), [user, login, register, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
