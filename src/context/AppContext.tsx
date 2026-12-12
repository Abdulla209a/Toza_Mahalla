import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, getActiveBearerToken, logOut, setCustomSessionToken } from '../lib/firebase.ts';
import type {
  CategoryDTO,
  DistrictDTO,
  Locale,
  NotificationDTO,
  OrganizationDTO,
  RegionDTO,
  RoleDTO,
  UserDTO,
} from '../shared/types.ts';

interface MetaData {
  categories: CategoryDTO[];
  regions: RegionDTO[];
  districts: DistrictDTO[];
  organizations: OrganizationDTO[];
  roles: RoleDTO[];
}

interface AppContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  user: UserDTO | null;
  authLoading: boolean;
  meta: MetaData;
  metaLoading: boolean;
  notifications: NotificationDTO[];
  unreadCount: number;
  refreshSession: (overrideToken?: string) => Promise<void>;
  refreshNotifications: () => Promise<void>;
  refreshMeta: () => Promise<void>;
  handleLogout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<Locale>('uz');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [user, setUser] = useState<UserDTO | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [meta, setMeta] = useState<MetaData>({
    categories: [],
    regions: [],
    districts: [],
    organizations: [],
    roles: [],
  });
  const [metaLoading, setMetaLoading] = useState<boolean>(true);
  const [notifications, setNotifications] = useState<NotificationDTO[]>([]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const setLocale = useCallback((loc: Locale) => {
    setLocaleState(loc);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const refreshMeta = useCallback(async () => {
    setMetaLoading(true);
    try {
      const res = await fetch('/api/meta');
      if (res.ok) {
        const data = (await res.json()) as MetaData;
        setMeta(data);
      }
    } catch (error) {
      console.error('Meta load failed:', error);
    } finally {
      setMetaLoading(false);
    }
  }, []);

  const refreshNotifications = useCallback(async (overrideToken?: string) => {
    try {
      const token = overrideToken || (await getActiveBearerToken());
      if (!token) {
        setNotifications([]);
        return;
      }
      const res = await fetch('/api/notifications', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { notifications: NotificationDTO[] };
        setNotifications(data.notifications);
      }
    } catch {
      // Ignore silent poll errors
    }
  }, []);

  const refreshSession = useCallback(
    async (overrideToken?: string) => {
      try {
        if (overrideToken) {
          setCustomSessionToken(overrideToken);
        }
        const token = overrideToken || (await getActiveBearerToken());
        if (!token) {
          setUser(null);
          setNotifications([]);
          return;
        }
        const res = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = (await res.json()) as { user: UserDTO };
          setUser(data.user);
          if (data.user.preferredLocale) {
            setLocaleState(data.user.preferredLocale);
          }
          await refreshNotifications(token);
        } else {
          setUser(null);
          setCustomSessionToken(null);
        }
      } catch (error) {
        console.error('Session refresh failed:', error);
        setUser(null);
      } finally {
        setAuthLoading(false);
      }
    },
    [refreshNotifications],
  );

  useEffect(() => {
    void refreshMeta();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        const token = await fbUser.getIdToken();
        await refreshSession(token);
      } else {
        await refreshSession();
      }
    });
    return () => unsub();
  }, [refreshMeta, refreshSession]);

  const handleLogout = useCallback(async () => {
    await logOut();
    setUser(null);
    setNotifications([]);
  }, []);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <AppContext.Provider
      value={{
        locale,
        setLocale,
        theme,
        toggleTheme,
        user,
        authLoading,
        meta,
        metaLoading,
        notifications,
        unreadCount,
        refreshSession,
        refreshNotifications,
        refreshMeta,
        handleLogout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext must be used inside AppProvider');
  return ctx;
}
