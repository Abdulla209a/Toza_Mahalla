import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppContext } from '../context/AppContext.tsx';
import { getLocalizedName } from '../i18n/translations.ts';
import type { AnalyticsOverviewDTO } from '../shared/types.ts';

export const AnalyticsPage: React.FC = () => {
  const { locale } = useAppContext();
  const [data, setData] = useState<AnalyticsOverviewDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/analytics/overview');
        if (!res.ok) throw new Error('Analitika ma’lumotlarini yuklab bo‘lmadi.');
        setData((await res.json()) as AnalyticsOverviewDTO);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Xatolik.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-[1360px] px-6 py-10 space-y-6">
        <div className="h-28 animate-pulse rounded-xl bg-white dark:bg-[#131A18] border border-slate-200 dark:border-[#1F2B27]" />
        <div className="h-80 animate-pulse rounded-xl bg-white dark:bg-[#131A18] border border-slate-200 dark:border-[#1F2B27]" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-[1360px] px-6 py-10">
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error || 'Ma’lumot topilmadi.'}
        </div>
      </div>
    );
  }

  const categoryChartData = data.byCategory.map((c) => ({
    name: getLocalizedName(c, locale),
    total: c.count,
    resolved: c.resolvedCount,
  }));

  const regionChartData = data.byRegion
    .filter((r) => r.count > 0)
    .slice(0, 8)
    .map((r) => ({
      name: getLocalizedName(r, locale),
      total: r.count,
      resolved: r.resolvedCount,
    }));

  return (
    <div className="mx-auto max-w-[1360px] px-6 py-10 space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Platforma tahlili va ochiq statistika
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Barcha ko‘rsatkichlar bevosita PostgreSQL ma’lumotlar bazasidagi haqiqiy murojaatlar asosida hisoblanadi.
        </p>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[
          { label: 'Jami murojaatlar', value: String(data.totalReports) },
          { label: 'Jarayonda', value: String(data.inProgressReports) },
          { label: 'Hal etilgan', value: String(data.resolvedReports) },
          {
            label: 'Hal etish darajasi',
            value:
              data.resolutionRatePercent !== null
                ? `${data.resolutionRatePercent}%`
                : 'Ma’lumot yo‘q',
          },
          {
            label: 'O‘rtacha hal etish vaqti',
            value:
              data.avgResolutionHours !== null
                ? `${data.avgResolutionHours} soat`
                : 'Ma’lumot yo‘q',
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-5"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</p>
            <p className="mt-2 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Toifalar kesimida murojaatlar
          </h2>
          {data.totalReports === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Grafikni ko‘rish uchun hali murojaatlar mavjud emas.
            </p>
          ) : (
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryChartData} margin={{ top: 8, right: 16, left: -12, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-18} textAnchor="end" height={60} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="total" name="Jami" fill="#047857" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="resolved" name="Hal etilgan" fill="#10B981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Oylik murojaatlar dinamikasi
          </h2>
          {data.monthlyTrends.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Oylik dinamika uchun ma’lumot yetarli emas.
            </p>
          ) : (
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.monthlyTrends} margin={{ top: 8, right: 16, left: -12, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="total" name="Jami" stroke="#047857" strokeWidth={2.5} />
                  <Line type="monotone" dataKey="resolved" name="Hal etilgan" stroke="#10B981" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Regional Breakdown + Organization Performance */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Tumanlar bo‘yicha muammolar zichligi
          </h2>
          {data.byDistrict.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Tumanlar kesimida hali murojaatlar qayd etilmagan.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-[#1F2B27] text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2 pr-4 font-semibold">Tuman</th>
                    <th className="py-2 pr-4 font-semibold">Hudud</th>
                    <th className="py-2 text-right font-semibold">Jami</th>
                    <th className="py-2 text-right font-semibold">Hal etilgan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1F2B27]">
                  {data.byDistrict.map((d) => (
                    <tr key={d.districtId}>
                      <td className="py-2.5 pr-4 font-medium">{d.districtNameUz}</td>
                      <td className="py-2.5 pr-4 text-slate-500 dark:text-slate-400">{d.regionNameUz}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{d.count}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {d.resolvedCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {regionChartData.length > 0 && (
            <div className="pt-4 h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={regionChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="total" name="Hudud" fill="#065F46" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Xizmat tashkilotlari samaradorligi
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-[#1F2B27] text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2 pr-4 font-semibold">Tashkilot</th>
                  <th className="py-2 text-right font-semibold">Biriktirilgan</th>
                  <th className="py-2 text-right font-semibold">Hal etilgan</th>
                  <th className="py-2 text-right font-semibold">O‘rtacha vaqt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1F2B27]">
                {data.organizationPerformance.map((org) => (
                  <tr key={org.organizationId}>
                    <td className="py-2.5 pr-4 font-medium">{org.name}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{org.assignedCount}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {org.resolvedCount}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {org.avgHours !== null ? `${org.avgHours} soat` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
