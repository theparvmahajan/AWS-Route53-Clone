'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, DEFAULT_ACCOUNT, User } from '@/lib/api';

interface Auth {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string, account?: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<Auth>(null as unknown as Auth);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const refresh = useCallback(async () => {
    setUser(await api.me().catch(() => null));
    setLoading(false);
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const login = async (username: string, password: string, account = '') => {
    await api.login(username, password);
    localStorage.setItem('account', account.trim() || DEFAULT_ACCOUNT);
    await refresh();
    router.push('/hosted-zones');
  };
  const logout = async () => {
    await api.logout().catch(() => {}); // still sign out locally if the server can't be reached
    sessionStorage.setItem('flash', 'You have been signed out successfully.');
    setUser(null);
    router.replace('/login');
  };

  return <AuthContext.Provider value={{ user, loading, login, logout }}>{children}</AuthContext.Provider>;
}
