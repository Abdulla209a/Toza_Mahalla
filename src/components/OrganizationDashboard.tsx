import React, { useCallback, useEffect, useState } from 'react';
import { useAppContext } from '../context/AppContext.tsx';
import { getLocalizedName } from '../i18n/translations.ts';
import { authFetch } from '../lib/firebase.ts';
import type { ReportListItemDTO } from '../shared/types.ts';
import { StatusText } from './StatusText.tsx';
import type { AppRoute } from './TopNav.tsx';

interface OrgDashboardStats {
  assignedTotal: number;
  awaitingStart: number;
  inProgress: number;
  resolved: number;
  overdue: number;
  avgResolutionHours: number | null;
}

interface OrganizationDashboardProps {
  onNavigate: (route: AppRoute, param?: string) => void;
}

export const OrganizationDashboard: React.FC<OrganizationDashboardProps> = ({ onNavigate }) => {
  const { locale, user } = useAppContext();
  const [stats, setStats] = useState<OrgDashboardStats | null>(null);
  const [reports, setReports] = useState<ReportListItemDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await authFetch('/api/org/dashboard');
      if (res.ok) {
        const d = (await res.json()) as { stats: OrgDashboardStats; reports: ReportListItemDTO[] };
        setStats(d.stats);
        setReports(d.reports);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  if (!user || (user.roleSlug !== 'org_operator' && user.roleSlug !== 'super_admin')) {
    return (
      <div className="mx-auto max-w-xl px-6 py-16 text-center space-y-4">
        <p className="text-sm text-red-600 dark:text-red-400">
          Ushbu ishchi maydon faqat tashkilot operatorlari uchun mo‘ljallangan.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="rounded-lg border border-slate-200 dark:border-[#1F2B27] px-4 py-2 text-xs font-semibold"
        >
          Bosh sahifaga qaytish
        </button>
      </div>
    );
  }

  const quickStatus = async (reportId: number, toStatus: 'in_progress' | 'resolved') => {
    const res = await authFetch(`/api/reports/${reportId}/status`, {
      method: 'POST',
      body: JSON.stringify({
        toStatus,
        reason:
          toStatus === 'in_progress'
            ? 'Tashkilot brigadasi ijroni boshladi'
            : 'Muammo tashkilot tomonidan bartaraf etildi',
      }),
    });
    if (res.ok) {
      setMessage('Topshiriq holati yangilandi.');
      await loadQueue();
    }
  };

  return (
    <div className="mx-auto max-w-[1360px] px-6 py-10 space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Tashkilot ijro maydoni
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {user.organizations.map((o) => o.name).join(', ') || 'Barcha tashkilotlar (Super Admin)'}
        </p>
      </div>

      {stats && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
          <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-4">
            <p className="text-xs text-slate-500">Biriktirilgan</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums">{stats.assignedTotal}</p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-4">
            <p className="text-xs text-slate-500">Boshlanishi kutilmoqda</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-indigo-600">
              {stats.awaitingStart}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-4">
            <p className="text-xs text-slate-500">Jarayonda</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-sky-600">
              {stats.inProgress}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-4">
            <p className="text-xs text-slate-500">Hal etilgan</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-600">
              {stats.resolved}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-4">
            <p className="text-xs text-slate-500">Muddati o‘tgan</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-red-600">
              {stats.overdue}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-4">
            <p className="text-xs text-slate-500">O‘rtacha vaqt</p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums">
              {stats.avgResolutionHours !== null ? `${stats.avgResolutionHours} soat` : '—'}
            </p>
          </div>
        </div>
      )}

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/30 p-3.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {message}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18]">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Yuklanmoqda...</div>
        ) : reports.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Sizning tashkilotingizga hozircha topshiriqlar biriktirilmagan.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-[#1F2B27] bg-slate-50 dark:bg-[#0F1513] text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Kuzatuv</th>
                <th className="px-4 py-3 font-semibold">Muammo</th>
                <th className="px-4 py-3 font-semibold">Toifa & Manzil</th>
                <th className="px-4 py-3 font-semibold">Holat</th>
                <th className="px-4 py-3 text-right font-semibold">Ijro amallari</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1F2B27]">
              {reports.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-mono font-semibold">{r.trackingNumber}</td>
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{r.title}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {getLocalizedName(r.category, locale)} · {r.address}
                  </td>
                  <td className="px-4 py-3">
                    <StatusText status={r.status} locale={locale} />
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    {(r.status === 'assigned' || r.status === 'reopened') && (
                      <button
                        type="button"
                        onClick={() => void quickStatus(r.id, 'in_progress')}
                        className="rounded bg-sky-700 px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        Ijroga olish
                      </button>
                    )}
                    {(r.status === 'assigned' || r.status === 'in_progress' || r.status === 'reopened') && (
                      <button
                        type="button"
                        onClick={() => void quickStatus(r.id, 'resolved')}
                        className="rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        Hal qilindi
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigate('detail', r.trackingNumber)}
                      className="font-semibold text-slate-700 dark:text-slate-200 hover:underline"
                    >
                      Batafsil
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
