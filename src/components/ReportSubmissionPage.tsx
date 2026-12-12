import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ImagePlus, Trash2 } from 'lucide-react';
import { useAppContext } from '../context/AppContext.tsx';
import { getLocalizedName } from '../i18n/translations.ts';
import { authFetch } from '../lib/firebase.ts';
import type { ReportPriority } from '../shared/types.ts';
import { InteractiveMap } from './InteractiveMap.tsx';
import type { AppRoute } from './TopNav.tsx';

interface ReportSubmissionPageProps {
  onNavigate: (route: AppRoute, param?: string) => void;
}

interface DuplicateCandidate {
  id: number;
  trackingNumber: string;
  title: string;
  address: string;
  distanceMeters: number;
}

export const ReportSubmissionPage: React.FC<ReportSubmissionPageProps> = ({ onNavigate }) => {
  const { locale, user, meta } = useAppContext();

  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [regionId, setRegionId] = useState<string>('');
  const [districtId, setDistrictId] = useState<string>('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [additionalInfo, setAdditionalInfo] = useState('');
  const [priority, setPriority] = useState<ReportPriority>('medium');
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: 41.311081,
    lng: 69.240562,
  });

  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateCandidate[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdTracking, setCreatedTracking] = useState<string | null>(null);

  useEffect(() => {
    if (meta.regions.length > 0 && !regionId) {
      const tashkent = meta.regions.find((r) => r.code === 'TAS') ?? meta.regions[0];
      if (tashkent) {
        setRegionId(String(tashkent.id));
        setCoords({ lat: tashkent.centerLat, lng: tashkent.centerLng });
      }
    }
    if (meta.categories.length > 0 && !categoryId) {
      setCategoryId(String(meta.categories[0]!.id));
    }
  }, [meta.regions, meta.categories, regionId, categoryId]);

  const availableDistricts = useMemo(() => {
    return meta.districts.filter((d) => d.regionId === Number(regionId));
  }, [meta.districts, regionId]);

  useEffect(() => {
    if (availableDistricts.length > 0) {
      const currentValid = availableDistricts.some((d) => d.id === Number(districtId));
      if (!currentValid) {
        const first = availableDistricts[0]!;
        setDistrictId(String(first.id));
        setCoords({ lat: first.centerLat, lng: first.centerLng });
      }
    }
  }, [availableDistricts, districtId]);

  // Duplicate report detection within 150m
  useEffect(() => {
    if (!user || !categoryId) return;
    const timer = setTimeout(async () => {
      try {
        const res = await authFetch(
          `/api/reports/duplicates?categoryId=${categoryId}&latitude=${coords.lat}&longitude=${coords.lng}`,
        );
        if (res.ok) {
          const data = (await res.json()) as { duplicates: DuplicateCandidate[] };
          setDuplicates(data.duplicates);
        }
      } catch {
        // Ignore silent duplicate check errors
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [user, categoryId, coords.lat, coords.lng]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    const valid: File[] = [];
    for (const f of selected) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) {
        setError('Faqat JPEG, PNG yoki WebP rasmlarni tanlang.');
        continue;
      }
      if (f.size > 5 * 1024 * 1024) {
        setError('Har bir rasm hajmi 5 MB dan oshmasligi kerak.');
        continue;
      }
      valid.push(f);
    }
    const combined = [...files, ...valid].slice(0, 5);
    setFiles(combined);
    setPreviews(combined.map((f) => URL.createObjectURL(f)));
  };

  const removeFile = (idx: number) => {
    const next = files.filter((_, i) => i !== idx);
    setFiles(next);
    setPreviews(next.map((f) => URL.createObjectURL(f)));
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-6 py-16 text-center space-y-5">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Murojaat yuborish uchun tizimga kiring
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Muammo holatini kuzatish, rasmlar yuklash va rasmiy javoblarni olish uchun hisobingizga kirishingiz zarur.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('auth')}
          className="rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
        >
          Kirish yoki ro‘yxatdan o‘tish
        </button>
      </div>
    );
  }

  if (createdTracking) {
    return (
      <div className="mx-auto max-w-xl px-6 py-16">
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-white dark:bg-[#131A18] p-8 text-center space-y-5">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Murojaatingiz qabul qilindi
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Murojaatingiz moderatsiya navbatiga yuborildi. Kuzatuv raqamingiz:
          </p>
          <div className="mx-auto inline-block rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-5 py-2.5 font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400">
            {createdTracking}
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('detail', createdTracking)}
              className="rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Murojaatni ochish
            </button>
            <button
              type="button"
              onClick={() => onNavigate('citizen')}
              className="rounded-lg border border-slate-200 dark:border-[#1F2B27] px-5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              Mening kabinetim
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await authFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          title,
          categoryId: Number(categoryId),
          regionId: Number(regionId),
          districtId: Number(districtId),
          description,
          address,
          additionalInfo,
          latitude: coords.lat,
          longitude: coords.lng,
          priority,
          isPublic: true,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Murojaatni yuborib bo‘lmadi.');
      }

      const createdReport = data.report as { id: number; trackingNumber: string };

      if (files.length > 0) {
        const formData = new FormData();
        formData.append('imageType', 'initial');
        for (const f of files) {
          formData.append('images', f);
        }
        const imgRes = await authFetch(`/api/reports/${createdReport.id}/images`, {
          method: 'POST',
          body: formData,
        });
        if (!imgRes.ok) {
          const imgErr = await imgRes.json();
          throw new Error(imgErr.error || 'Murojaat saqlandi, lekin rasmlarni yuklashda xatolik.');
        }
      }

      setCreatedTracking(createdReport.trackingNumber);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xatolik yuz berdi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1200px] px-6 py-10 space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Yangi muammo haqida xabar berish
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Muammoning aniq joylashuvini xaritada belgilang va tasdiqlovchi fotosuratlarni yuklang.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {duplicates.length > 0 && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Yaqin atrofda (150 m) o‘xshash faol murojaatlar topildi:</span>
          </div>
          <div className="space-y-1.5">
            {duplicates.map((dup) => (
              <div key={dup.id} className="flex items-center justify-between text-xs text-amber-900 dark:text-amber-200">
                <span>
                  <strong className="font-mono">{dup.trackingNumber}</strong> · {dup.title} ({dup.distanceMeters} m)
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('detail', dup.trackingNumber)}
                  className="font-semibold underline hover:text-amber-700"
                >
                  Ko‘rish
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-5 rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-6">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Muammo sarlavhasi *
            </label>
            <input
              type="text"
              required
              minLength={5}
              maxLength={180}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Masalan: Chilonzor 7-mavzeda chiqindi konteynerlari to‘lib ketgan"
              className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Muammo toifasi *
              </label>
              <select
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
              >
                {meta.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {getLocalizedName(cat, locale)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Muhimlik darajasi
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as ReportPriority)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
              >
                <option value="low">Past</option>
                <option value="medium">O‘rtacha</option>
                <option value="high">Yuqori</option>
                <option value="urgent">Shoshilinch</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Hudud / Viloyat *
              </label>
              <select
                required
                value={regionId}
                onChange={(e) => {
                  const id = e.target.value;
                  setRegionId(id);
                  const reg = meta.regions.find((r) => r.id === Number(id));
                  if (reg) setCoords({ lat: reg.centerLat, lng: reg.centerLng });
                }}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
              >
                {meta.regions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {getLocalizedName(r, locale)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Tuman / Shahar *
              </label>
              <select
                required
                value={districtId}
                onChange={(e) => {
                  const id = e.target.value;
                  setDistrictId(id);
                  const dist = availableDistricts.find((d) => d.id === Number(id));
                  if (dist) setCoords({ lat: dist.centerLat, lng: dist.centerLng });
                }}
                className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
              >
                {availableDistricts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {getLocalizedName(d, locale)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Aniq manzil (mahalla, ko‘cha, uy) *
            </label>
            <input
              type="text"
              required
              minLength={4}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Masalan: Bunyodkor ko‘chasi, 14-uy oldi"
              className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Batafsil tavsif *
            </label>
            <textarea
              required
              minLength={15}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Muammo qachondan beri mavjudligi, aholiga qanday ta’sir qilayotgani haqida batafsil yozing..."
              className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Qo‘shimcha ma’lumot (ixtiyoriy)
            </label>
            <input
              type="text"
              value={additionalInfo}
              onChange={(e) => setAdditionalInfo(e.target.value)}
              placeholder="Mo‘ljal yoki qo‘shimcha izoh"
              className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Fotosuratlar (maksimum 5 ta, har biri 5 MB gacha)
            </label>
            <label className="mt-2 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 dark:border-[#2A3934] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-4 py-4 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-emerald-600">
              <ImagePlus className="h-4 w-4 text-emerald-600" />
              <span>Rasm tanlash (JPEG, PNG, WebP)</span>
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
            {previews.length > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5">
                {previews.map((src, i) => (
                  <div key={src} className="relative aspect-square overflow-hidden rounded-lg border border-slate-200 dark:border-[#1F2B27]">
                    <img src={src} alt={`Rasm ${i + 1}`} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeFile(i)}
                      aria-label="Rasmni olib tashlash"
                      className="absolute right-1 top-1 rounded bg-black/70 p-1 text-white hover:bg-red-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-emerald-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50"
          >
            {submitting ? 'Yuborilmoqda...' : 'Murojaatni yuborish'}
          </button>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-5 space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Xaritadan joylashuvni belgilash
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Xaritada kerakli nuqtaga bosing yoki &quot;Mening joylashuvim&quot; tugmasidan foydalaning.
              </p>
            </div>

            <InteractiveMap
              locale={locale}
              mode="picker"
              center={[coords.lat, coords.lng]}
              zoom={13}
              selectedCoords={coords}
              onSelectCoords={(lat, lng) => setCoords({ lat, lng })}
              heightClass="h-[340px]"
            />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Kenglik (Latitude)
                </label>
                <input
                  type="number"
                  step="0.000001"
                  value={coords.lat}
                  onChange={(e) =>
                    setCoords((prev) => ({ ...prev, lat: Number(e.target.value) || prev.lat }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 font-mono text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Uzunlik (Longitude)
                </label>
                <input
                  type="number"
                  step="0.000001"
                  value={coords.lng}
                  onChange={(e) =>
                    setCoords((prev) => ({ ...prev, lng: Number(e.target.value) || prev.lng }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 font-mono text-xs tabular-nums"
                />
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
