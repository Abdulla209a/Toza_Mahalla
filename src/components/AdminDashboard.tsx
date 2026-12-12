import React, { useCallback, useEffect, useState } from 'react';
import { useAppContext } from '../context/AppContext.tsx';
import { getLocalizedName, ROLE_LABELS, STATUS_LABELS } from '../i18n/translations.ts';
import { authFetch } from '../lib/firebase.ts';
import { REPORT_STATUSES } from '../lib/workflow.ts';
import type { AnalyticsOverviewDTO, ReportListItemDTO, ReportStatus, RoleSlug } from '../shared/types.ts';
import { AnalyticsPage } from './AnalyticsPage.tsx';
import { StatusText } from './StatusText.tsx';
import type { AppRoute } from './TopNav.tsx';

interface AdminUserRow {
  id: number;
  email: string;
  fullName: string;
  phone: string | null;
  roleSlug: RoleSlug;
  roleNameUz: string;
  isActive: boolean;
  organizations: Array<{ organizationId: number; organizationName: string }>;
  createdAt: string;
}

interface AuditLogRow {
  id: number;
  action: string;
  entityType: string;
  entityId: string;
  actorName: string | null;
  actorEmail: string | null;
  ipAddress: string | null;
  createdAt: string;
}

interface AdminDashboardProps {
  onNavigate: (route: AppRoute, param?: string) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onNavigate }) => {
  const { locale, user, meta, refreshMeta } = useAppContext();
  const [tab, setTab] = useState<'moderation' | 'users' | 'orgs' | 'audit' | 'analytics'>('moderation');

  const [analytics, setAnalytics] = useState<AnalyticsOverviewDTO | null>(null);
  const [reports, setReports] = useState<ReportListItemDTO[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkOrgId, setBulkOrgId] = useState<string>('');
  const [message, setMessage] = useState<string | null>(null);

  const [adminUsers, setAdminUsers] = useState<AdminUserRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [dupRadius, setDupRadius] = useState(150);

  // Create org state
  const [orgName, setOrgName] = useState('');
  const [orgEmail, setOrgEmail] = useState('');
  const [orgPhone, setOrgPhone] = useState('');
  const [orgDesc, setOrgDesc] = useState('');
  const [orgRegionId, setOrgRegionId] = useState('');

  const loadData = useCallback(async () => {
    if (!user) return;
    const params = new URLSearchParams({ includeAll: 'true', limit: '50' });
    if (statusFilter) params.set('status', statusFilter);
    if (search.trim()) params.set('search', search.trim());

    const [aRes, rRes] = await Promise.all([
      fetch('/api/analytics/overview'),
      authFetch(`/api/reports?${params.toString()}`),
    ]);
    if (aRes.ok) setAnalytics((await aRes.json()) as AnalyticsOverviewDTO);
    if (rRes.ok) {
      const rData = (await rRes.json()) as { items: ReportListItemDTO[] };
      setReports(rData.items);
    }

    if (tab === 'users') {
      const uRes = await authFetch('/api/admin/users');
      if (uRes.ok) {
        const uData = (await uRes.json()) as { users: AdminUserRow[] };
        setAdminUsers(uData.users);
      }
    }

    if (tab === 'audit') {
      const lRes = await authFetch('/api/admin/audit-logs?limit=50');
      if (lRes.ok) {
        const lData = (await lRes.json()) as { logs: AuditLogRow[] };
        setAuditLogs(lData.logs);
      }
      if (user.roleSlug === 'super_admin') {
        const sRes = await authFetch('/api/admin/settings');
        if (sRes.ok) {
          const sData = (await sRes.json()) as { settings: Array<{ key: string; value: { meters?: number } }> };
          const rad = sData.settings.find((s) => s.key === 'duplicate_radius_meters');
          if (rad?.value?.meters) setDupRadius(rad.value.meters);
        }
      }
    }
  }, [user, statusFilter, search, tab]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (meta.organizations[0] && !bulkOrgId) setBulkOrgId(String(meta.organizations[0].id));
    if (meta.regions[0] && !orgRegionId) setOrgRegionId(String(meta.regions[0].id));
  }, [meta.organizations, meta.regions, bulkOrgId, orgRegionId]);

  if (!user || (user.roleSlug !== 'super_admin' && user.roleSlug !== 'moderator')) {
    return (
      <div className="mx-auto max-w-xl px-6 py-16 text-center space-y-4">
        <p className="text-sm text-red-600 dark:text-red-400">
          Ushbu bo‘lim faqat moderator va administratorlar uchun ochiq.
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

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleBulkAction = async (action: 'approve' | 'reject' | 'assign') => {
    if (selectedIds.length === 0) return;
    setMessage(null);
    const res = await authFetch('/api/admin/reports/bulk', {
      method: 'POST',
      body: JSON.stringify({
        reportIds: selectedIds,
        action,
        organizationId: action === 'assign' ? Number(bulkOrgId) : undefined,
      }),
    });
    if (res.ok) {
      setSelectedIds([]);
      setMessage('Ommaviy amal bajarildi.');
      await loadData();
    }
  };

  const handleUpdateUser = async (
    targetId: number,
    payload: { roleSlug?: RoleSlug; isActive?: boolean; organizationId?: number | null },
  ) => {
    const res = await authFetch(`/api/admin/users/${targetId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setMessage('Foydalanuvchi huquqlari yangilandi.');
      await loadData();
    }
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/organizations', {
      method: 'POST',
      body: JSON.stringify({
        name: orgName,
        email: orgEmail,
        phone: orgPhone,
        description: orgDesc,
        regionId: Number(orgRegionId),
      }),
    });
    if (res.ok) {
      setOrgName('');
      setOrgEmail('');
      setOrgPhone('');
      setOrgDesc('');
      setMessage('Yangi tashkilot qo‘shildi.');
      await refreshMeta();
    }
  };

  const handleSaveDupRadius = async () => {
    const res = await authFetch('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ key: 'duplicate_radius_meters', value: { meters: dupRadius } }),
    });
    if (res.ok) setMessage('Platforma sozlamasi saqlandi.');
  };

  return (
    <div className="mx-auto max-w-[1360px] px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Boshqaruv va moderatsiya paneli
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {user.fullName} · {ROLE_LABELS[locale][user.roleSlug]}
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-[#161F1C] p-1">
          {[
            { id: 'moderation', label: 'Moderatsiya' },
            { id: 'users', label: 'Foydalanuvchilar' },
            { id: 'orgs', label: 'Tashkilotlar & Toifalar' },
            { id: 'audit', label: 'Audit & Sozlamalar' },
            { id: 'analytics', label: 'Tahlil' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === t.id
                  ? 'bg-white dark:bg-[#0B0F0E] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Summary KPIs */}
      {analytics && tab !== 'analytics' && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-4">
            <p className="text-xs text-slate-500">Foydalanuvchilar</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums">{analytics.totalUsers}</p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-4">
            <p className="text-xs text-slate-500">Jami murojaatlar</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums">{analytics.totalReports}</p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-4">
            <p className="text-xs text-slate-500">Moderatsiya kutmoqda</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-600">
              {analytics.pendingModeration}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-4">
            <p className="text-xs text-slate-500">Ijro jarayonida</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-sky-600">
              {analytics.inProgressReports}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-4">
            <p className="text-xs text-slate-500">Hal etilgan</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-600">
              {analytics.resolvedReports}
            </p>
          </div>
        </div>
      )}

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/30 p-3.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {message}
        </div>
      )}

      {tab === 'moderation' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-4">
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Qidiruv (raqam, sarlavha)..."
                className="rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-1.5 text-xs"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-1.5 text-xs"
              >
                <option value="">Barcha holatlar</option>
                {REPORT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[locale][s as ReportStatus]}
                  </option>
                ))}
              </select>
            </div>

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold">Tanlandi: {selectedIds.length}</span>
                <button
                  type="button"
                  onClick={() => handleBulkAction('approve')}
                  className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Tasdiqlash
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkAction('reject')}
                  className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Rad etish
                </button>
                <select
                  value={bulkOrgId}
                  onChange={(e) => setBulkOrgId(e.target.value)}
                  className="rounded-md border border-slate-200 dark:border-[#1F2B27] px-2 py-1 text-xs"
                >
                  {meta.organizations.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => handleBulkAction('assign')}
                  className="rounded-md bg-slate-900 dark:bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Biriktirish
                </button>
              </div>
            )}
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-[#1F2B27] bg-slate-50 dark:bg-[#0F1513] text-slate-500">
                <tr>
                  <th className="px-3 py-3 w-8"></th>
                  <th className="px-3 py-3 font-semibold">Kuzatuv</th>
                  <th className="px-3 py-3 font-semibold">Sarlavha</th>
                  <th className="px-3 py-3 font-semibold">Hudud</th>
                  <th className="px-3 py-3 font-semibold">Tashkilot</th>
                  <th className="px-3 py-3 font-semibold">Holat</th>
                  <th className="px-3 py-3 text-right font-semibold">Boshqarish</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1F2B27]">
                {reports.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-[#18221F]">
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(r.id)}
                        onChange={() => toggleSelect(r.id)}
                      />
                    </td>
                    <td className="px-3 py-3 font-mono font-semibold">{r.trackingNumber}</td>
                    <td className="px-3 py-3 font-medium text-slate-900 dark:text-white">
                      {r.title}
                    </td>
                    <td className="px-3 py-3 text-slate-500">{r.district.nameUz}</td>
                    <td className="px-3 py-3 text-slate-600 dark:text-slate-300">
                      {r.assignedOrganization?.name || '—'}
                    </td>
                    <td className="px-3 py-3">
                      <StatusText status={r.status} locale={locale} />
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onNavigate('detail', r.trackingNumber)}
                        className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        Ko‘rish & Boshqarish
                      </button>
                    </td>
                  </tr>
                ))}
                {reports.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Murojaatlar topilmadi.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-[#1F2B27] bg-slate-50 dark:bg-[#0F1513] text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Foydalanuvchi</th>
                <th className="px-4 py-3 font-semibold">Email</th>
                <th className="px-4 py-3 font-semibold">Rol</th>
                <th className="px-4 py-3 font-semibold">Tashkilot</th>
                <th className="px-4 py-3 font-semibold">Holat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1F2B27]">
              {adminUsers.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium">{u.fullName}</td>
                  <td className="px-4 py-3 font-mono text-slate-500">{u.email}</td>
                  <td className="px-4 py-3">
                    {user.roleSlug === 'super_admin' ? (
                      <select
                        value={u.roleSlug}
                        onChange={(e) =>
                          void handleUpdateUser(u.id, { roleSlug: e.target.value as RoleSlug })
                        }
                        className="rounded border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-2 py-1 text-xs"
                      >
                        <option value="citizen">Fuqaro</option>
                        <option value="moderator">Moderator</option>
                        <option value="org_operator">Tashkilot operatori</option>
                        <option value="super_admin">Super administrator</option>
                      </select>
                    ) : (
                      ROLE_LABELS[locale][u.roleSlug]
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {user.roleSlug === 'super_admin' ? (
                      <select
                        value={u.organizations[0]?.organizationId ?? ''}
                        onChange={(e) =>
                          void handleUpdateUser(u.id, {
                            organizationId: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        className="rounded border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-2 py-1 text-xs"
                      >
                        <option value="">Tashkilot biriktirilmagan</option>
                        {meta.organizations.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      u.organizations[0]?.organizationName || '—'
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {user.roleSlug === 'super_admin' ? (
                      <button
                        type="button"
                        onClick={() => void handleUpdateUser(u.id, { isActive: !u.isActive })}
                        className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                          u.isActive
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                            : 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400'
                        }`}
                      >
                        {u.isActive ? 'Faol' : 'Bloklangan'}
                      </button>
                    ) : u.isActive ? (
                      'Faol'
                    ) : (
                      'Bloklangan'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'orgs' && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="font-display text-lg font-bold">Xizmat tashkilotlari ({meta.organizations.length})</h2>
            <div className="divide-y divide-slate-200 dark:divide-[#1F2B27] rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18]">
              {meta.organizations.map((org) => (
                <div key={org.id} className="p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold">{org.name}</h3>
                    <span className="font-mono text-xs text-slate-500">{org.phone}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{org.description}</p>
                </div>
              ))}
            </div>

            <h2 className="font-display text-lg font-bold pt-4">Muammo toifalari ({meta.categories.length})</h2>
            <div className="divide-y divide-slate-200 dark:divide-[#1F2B27] rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18]">
              {meta.categories.map((cat) => (
                <div key={cat.id} className="flex items-center justify-between p-3.5 text-xs">
                  <span className="font-semibold">{getLocalizedName(cat, locale)}</span>
                  <span className="font-mono text-slate-500">SLA: {cat.slaHours} soat</span>
                </div>
              ))}
            </div>
          </div>

          {user.roleSlug === 'super_admin' && (
            <form
              onSubmit={handleCreateOrg}
              className="lg:col-span-5 h-fit rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-6 space-y-4"
            >
              <h2 className="font-display text-base font-bold">Yangi tashkilot qo‘shish</h2>
              <input
                type="text"
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Tashkilot nomi"
                className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-sm"
              />
              <input
                type="email"
                required
                value={orgEmail}
                onChange={(e) => setOrgEmail(e.target.value)}
                placeholder="Rasmiy email"
                className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={orgPhone}
                onChange={(e) => setOrgPhone(e.target.value)}
                placeholder="Telefon"
                className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-sm"
              />
              <select
                value={orgRegionId}
                onChange={(e) => setOrgRegionId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-sm"
              >
                {meta.regions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nameUz}
                  </option>
                ))}
              </select>
              <textarea
                rows={3}
                required
                value={orgDesc}
                onChange={(e) => setOrgDesc(e.target.value)}
                placeholder="Faoliyat yo‘nalishi tavsifi"
                className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-emerald-700 py-2.5 text-xs font-semibold text-white"
              >
                Tashkilotni saqlash
              </button>
            </form>
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="space-y-6">
          {user.roleSlug === 'super_admin' && (
            <div className="flex flex-wrap items-end gap-4 rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Takroriy murojaatlarni aniqlash radiusi (metr)
                </label>
                <input
                  type="number"
                  value={dupRadius}
                  onChange={(e) => setDupRadius(Number(e.target.value))}
                  className="mt-1 rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 font-mono text-sm"
                />
              </div>
              <button
                type="button"
                onClick={handleSaveDupRadius}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white"
              >
                Sozlamani saqlash
              </button>
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-[#1F2B27] bg-slate-50 dark:bg-[#0F1513] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Vaqt</th>
                  <th className="px-4 py-3 font-semibold">Foydalanuvchi</th>
                  <th className="px-4 py-3 font-semibold">Harakat</th>
                  <th className="px-4 py-3 font-semibold">Obyekt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1F2B27]">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2.5 font-mono text-slate-500 tabular-nums">
                      {new Date(log.createdAt).toLocaleString('uz-UZ')}
                    </td>
                    <td className="px-4 py-2.5">{log.actorName || log.actorEmail || 'Tizim'}</td>
                    <td className="px-4 py-2.5 font-mono font-medium">{log.action}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-500">
                      {log.entityType} #{log.entityId}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'analytics' && <AnalyticsPage />}
    </div>
  );
};
