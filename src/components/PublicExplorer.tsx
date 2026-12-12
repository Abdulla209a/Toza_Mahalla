import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useAppContext } from '../context/AppContext.tsx';
import { getLocalizedName, STATUS_LABELS, UI_COPY } from '../i18n/translations.ts';
import { REPORT_STATUSES } from '../lib/workflow.ts';
import type { ReportListItemDTO, ReportStatus } from '../shared/types.ts';
import { InteractiveMap } from './InteractiveMap.tsx';
import { StatusText } from './StatusText.tsx';
import type { AppRoute } from './TopNav.tsx';

interface PublicExplorerProps {
  initialMode: 'list' | 'map';
  onNavigate: (route: AppRoute, param?: string) => void;
}

export const PublicExplorer: React.FC<PublicExplorerProps> = ({ initialMode, onNavigate }) => {
  const { locale, meta } = useAppContext();
  const copy = UI_COPY[locale].common;

  const [viewMode, setViewMode] = useState<'list' | 'map'>(initialMode);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [regionId, setRegionId] = useState<string>('');
  const [districtId, setDistrictId] = useState<string>('');
  const [status, setStatus] = useState<string>('');
  const [sort, setSort] = useState<'newest' | 'oldest' | 'priority'>('newest');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<ReportListItemDTO[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setViewMode(initialMode);
  }, [initialMode]);

  const filteredDistricts = useMemo(() => {
    if (!regionId) return meta.districts;
    return meta.districts.filter((d) => d.regionId === Number(regionId));
  }, [meta.districts, regionId]);

  const mapCenter = useMemo<[number, number]>(() => {
    if (districtId) {
      const dist = meta.districts.find((d) => d.id === Number(districtId));
      if (dist) return [dist.centerLat, dist.centerLng];
    }
    if (regionId) {
      const reg = meta.regions.find((r) => r.id === Number(regionId));
      if (reg) return [reg.centerLat, reg.centerLng];
    }
    return [41.311081, 69.240562];
  }, [districtId, regionId, meta.districts, meta.regions]);

  const mapZoom = districtId ? 13 : regionId ? 10 : 6;

  const fetchReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (categoryId) params.set('categoryId', categoryId);
      if (regionId) params.set('regionId', regionId);
      if (districtId) params.set('districtId', districtId);
      if (status) params.set('status', status);
      params.set('sort', sort);
      params.set('page', String(page));
      params.set('limit', viewMode === 'map' ? '100' : '12');

      const res = await fetch(`/api/reports?${params.toString()}`);
      if (!res.ok) {
        throw new Error('Ma’lumotlarni yuklab bo‘lmadi.');
      }
      const data = (await res.json()) as { items: ReportListItemDTO[]; total: number };
      setItems(data.items);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xatolik yuz berdi.');
    } finally {
      setLoading(false);
    }
  }, [search, categoryId, regionId, districtId, status, sort, page, viewMode]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchReports();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchReports]);

  const totalPages = Math.max(1, Math.ceil(total / 12));

  return (
    <div className="mx-auto max-w-[1360px] px-6 py-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {viewMode === 'map'
              ? 'Interaktiv muammolar xaritasi'
              : 'Ochiq mahalla murojaatlari reyestri'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Jami topilgan murojaatlar: <span className="font-mono font-semibold tabular-nums">{total}</span>
          </p>
        </div>

        {/* Functional Segmented View Switcher */}
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-[#161F1C] p-1">
          <button
            type="button"
            onClick={() => {
              setViewMode('list');
              setPage(1);
            }}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              viewMode === 'list'
                ? 'bg-white dark:bg-[#0B0F0E] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            Ro‘yxat ko‘rinishi
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode('map');
              setPage(1);
            }}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              viewMode === 'map'
                ? 'bg-white dark:bg-[#0B0F0E] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            Xarita ko‘rinishi
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={copy.searchPlaceholder}
            className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] py-2 pl-9 pr-3 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <select
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
        >
          <option value="">{copy.allCategories}</option>
          {meta.categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {getLocalizedName(cat, locale)}
            </option>
          ))}
        </select>

        <select
          value={regionId}
          onChange={(e) => {
            setRegionId(e.target.value);
            setDistrictId('');
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
        >
          <option value="">{copy.allRegions}</option>
          {meta.regions.map((reg) => (
            <option key={reg.id} value={reg.id}>
              {getLocalizedName(reg, locale)}
            </option>
          ))}
        </select>

        <select
          value={districtId}
          onChange={(e) => {
            setDistrictId(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
        >
          <option value="">{copy.allDistricts}</option>
          {filteredDistricts.map((d) => (
            <option key={d.id} value={d.id}>
              {getLocalizedName(d, locale)}
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
          >
            <option value="">{copy.allStatuses}</option>
            {REPORT_STATUSES.filter((s) => s !== 'rejected').map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[locale][s as ReportStatus]}
              </option>
            ))}
          </select>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as 'newest' | 'oldest' | 'priority')}
            aria-label="Saralash"
            className="rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-2.5 py-2 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
          >
            <option value="newest">Yangi</option>
            <option value="oldest">Eski</option>
            <option value="priority">Muhimlik</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {viewMode === 'map' ? (
        <div className="space-y-4">
          <InteractiveMap
            reports={items}
            locale={locale}
            mode="explorer"
            center={mapCenter}
            zoom={mapZoom}
            onSelectReport={(r) => onNavigate('detail', r.trackingNumber)}
            heightClass="h-[580px]"
          />
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span>Jami xaritada: {items.length} ta nuqta</span>
            <span aria-hidden="true">·</span>
            <span>Yashil halqali belgi — hal qilingan murojaatlar</span>
            <span aria-hidden="true">·</span>
            <span>Raqamli doira — hududiy klaster (bosib yaqinlashtiring)</span>
          </div>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18]"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-12 text-center space-y-4">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Murojaatlar topilmadi
          </h3>
          <p className="mx-auto max-w-md text-sm text-slate-600 dark:text-slate-400">
            Tanlangan filtrlar bo‘yicha natija mavjud emas. Filtrlarni tozalang yoki yangi mahalla muammosini yuboring.
          </p>
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryId('');
                setRegionId('');
                setDistrictId('');
                setStatus('');
              }}
              className="rounded-lg border border-slate-200 dark:border-[#1F2B27] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Filtrlarni tozalash
            </button>
            <button
              type="button"
              onClick={() => onNavigate('submit')}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Muammo yuborish
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {items.map((rep) => (
              <button
                key={rep.id}
                type="button"
                onClick={() => onNavigate('detail', rep.trackingNumber)}
                className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] text-left transition-colors hover:border-emerald-600/60"
              >
                {rep.images[0] && (
                  <div className="aspect-[16/9] w-full overflow-hidden bg-slate-100 dark:bg-[#0B0F0E]">
                    <img
                      src={rep.images[0].url}
                      alt={rep.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}
                <div className="flex flex-1 flex-col justify-between p-5 space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono">{rep.trackingNumber}</span>
                      <StatusText status={rep.status} locale={locale} />
                    </div>
                    <h3 className="mt-2 font-display text-base font-bold text-slate-900 dark:text-white line-clamp-2">
                      {rep.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 line-clamp-2">
                      {rep.description}
                    </p>
                  </div>

                  <div className="border-t border-slate-100 dark:border-[#1F2B27] pt-3 text-xs text-slate-500 dark:text-slate-400 space-y-1">
                    <div className="flex items-center gap-2">
                      <span>{getLocalizedName(rep.category, locale)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{rep.district.nameUz}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="truncate">{rep.address}</span>
                      <span className="font-mono tabular-nums shrink-0 ml-2">
                        {new Date(rep.createdAt).toLocaleDateString('uz-UZ')}
                      </span>
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 dark:border-[#1F2B27] pt-4">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Sahifa {page} / {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#1F2B27] px-3 py-1.5 text-xs font-medium disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Oldingi
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#1F2B27] px-3 py-1.5 text-xs font-medium disabled:opacity-40"
                >
                  Keyingi
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
