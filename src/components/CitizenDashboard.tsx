import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, LogOut, Plus, Settings } from 'lucide-react';
import { useAppContext } from '../context/AppContext.tsx';
import { getLocalizedName, ROLE_LABELS } from '../i18n/translations.ts';
import { authFetch } from '../lib/firebase.ts';
import type { Locale, ReportListItemDTO } from '../shared/types.ts';
import { StatusText } from './StatusText.tsx';
import type { AppRoute } from './TopNav.tsx';

interface CitizenDashboardProps {
  onNavigate: (route: AppRoute, param?: string) => void;
}

export const CitizenDashboard: React.FC<CitizenDashboardProps> = ({ onNavigate }) => {
  const {
    locale,
    setLocale,
    user,
    notifications,
    unreadCount,
    refreshNotifications,
    refreshSession,
    handleLogout,
  } = useAppContext();

  const [tab, setTab] = useState<'reports' | 'notifications' | 'profile'>('reports');
  const [reports, setReports] = useState<ReportListItemDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [preferredLocale, setPreferredLocale] = useState<Locale>(user?.preferredLocale || 'uz');
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const loadMine = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await authFetch('/api/reports?mineOnly=true&limit=100');
      if (res.ok) {
        const d = (await res.json()) as { items: ReportListItemDTO[] };
        setReports(d.items);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadMine();
  }, [loadMine]);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setPhone(user.phone || '');
      setPreferredLocale(user.preferredLocale);
    }
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-6 py-16 text-center space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Shaxsiy kabinetni ochish uchun tizimga kiring.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('auth')}
          className="rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Kirish
        </button>
      </div>
    );
  }

  const totalCount = reports.length;
  const pendingCount = reports.filter((r) =>
    ['submitted', 'pending_moderation', 'approved', 'assigned', 'in_progress', 'reopened'].includes(r.status),
  ).length;
  const resolvedCount = reports.filter((r) => r.status === 'resolved').length;
  const rejectedCount = reports.filter((r) => r.status === 'rejected').length;

  const handleMarkRead = async (id: number) => {
    await authFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    await refreshNotifications();
  };

  const handleMarkAllRead = async () => {
    await authFetch('/api/notifications/read-all', { method: 'POST' });
    await refreshNotifications();
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    const res = await authFetch('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ fullName, phone, preferredLocale }),
    });
    if (res.ok) {
      setLocale(preferredLocale);
      await refreshSession();
      setProfileMsg('Profil ma’lumotlari saqlandi.');
    }
  };

  return (
    <div className="mx-auto max-w-[1360px] px-6 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {user.fullName}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {user.email} · {ROLE_LABELS[locale][user.roleSlug]}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {(user.roleSlug === 'super_admin' || user.roleSlug === 'moderator') && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] px-3.5 py-2 text-xs font-semibold"
            >
              Admin paneli
            </button>
          )}
          {(user.roleSlug === 'org_operator' || user.roleSlug === 'super_admin') && (
            <button
              type="button"
              onClick={() => onNavigate('organization')}
              className="rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] px-3.5 py-2 text-xs font-semibold"
            >
              Tashkilot ishchi maydoni
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('submit')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Yangi murojaat</span>
          </button>
          <button
            type="button"
            onClick={() => {
              void handleLogout();
              onNavigate('landing');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#1F2B27] px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#19221F]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Chiqish</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Jami murojaatlarim</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums">{totalCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Jarayonda / Kutilmoqda</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {pendingCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Hal etilgan</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
            {resolvedCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Rad etilgan</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-red-600 dark:text-red-400">
            {rejectedCount}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-[#161F1C] p-1">
        <button
          type="button"
          onClick={() => setTab('reports')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-semibold ${
            tab === 'reports'
              ? 'bg-white dark:bg-[#0B0F0E] text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          Mening murojaatlarim ({totalCount})
        </button>
        <button
          type="button"
          onClick={() => setTab('notifications')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold ${
            tab === 'notifications'
              ? 'bg-white dark:bg-[#0B0F0E] text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <Bell className="h-3.5 w-3.5" />
          <span>Bildirishnomalar ({unreadCount})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('profile')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold ${
            tab === 'profile'
              ? 'bg-white dark:bg-[#0B0F0E] text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <Settings className="h-3.5 w-3.5" />
          <span>Profil sozlamalari</span>
        </button>
      </div>

      {tab === 'reports' && (
        <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Yuklanmoqda...</div>
          ) : reports.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Siz hali hech qanday murojaat yubormagansiz.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('submit')}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white"
              >
                Birinchi murojaatni yuborish
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-[#1F2B27] bg-slate-50 dark:bg-[#0F1513] text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Kuzatuv raqami</th>
                    <th className="px-4 py-3 font-semibold">Sarlavha</th>
                    <th className="px-4 py-3 font-semibold">Toifa</th>
                    <th className="px-4 py-3 font-semibold">Holat</th>
                    <th className="px-4 py-3 font-semibold">Sana</th>
                    <th className="px-4 py-3 text-right font-semibold">Amal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1F2B27]">
                  {reports.map((rep) => (
                    <tr key={rep.id} className="hover:bg-slate-50 dark:hover:bg-[#17201D]">
                      <td className="px-4 py-3 font-mono font-semibold">{rep.trackingNumber}</td>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                        {rep.title}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {getLocalizedName(rep.category, locale)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText status={rep.status} locale={locale} />
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                        {new Date(rep.createdAt).toLocaleDateString('uz-UZ')}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onNavigate('detail', rep.trackingNumber)}
                          className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          Ochish
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'notifications' && (
        <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold">Bildirishnomalar markazi</h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Barchasini o‘qilgan deb belgilash</span>
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className="text-sm text-slate-500">Hozircha bildirishnomalar yo‘q.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#1F2B27]">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`flex items-start justify-between gap-4 py-3.5 ${
                    n.isRead ? 'opacity-70' : ''
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {n.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                      {n.message}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-slate-400 tabular-nums">
                      {new Date(n.createdAt).toLocaleString('uz-UZ')}
                    </p>
                  </div>
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(n.id)}
                      className="shrink-0 rounded-md border border-slate-200 dark:border-[#1F2B27] px-2.5 py-1 text-[11px] font-semibold"
                    >
                      O‘qildi
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="max-w-lg rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-6 space-y-4"
        >
          <h2 className="font-display text-base font-bold">Profil ma’lumotlari</h2>
          {profileMsg && (
            <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs text-emerald-800 dark:text-emerald-300">
              {profileMsg}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              To‘liq ism
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Telefon raqami
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Interfeys tili
            </label>
            <select
              value={preferredLocale}
              onChange={(e) => setPreferredLocale(e.target.value as Locale)}
              className="mt-1 w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-sm"
            >
              <option value="uz">O‘zbekcha</option>
              <option value="ru">Русский</option>
              <option value="en">English</option>
            </select>
          </div>
          <button
            type="submit"
            className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white"
          >
            O‘zgarishlarni saqlash
          </button>
        </form>
      )}
    </div>
  );
};
