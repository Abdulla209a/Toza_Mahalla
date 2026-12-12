import React, { useEffect, useState } from 'react';
import { ArrowRight, ChevronDown, Globe, Moon, Sun } from 'lucide-react';
import { useAppContext } from '../context/AppContext.tsx';
import { getLocalizedName, UI_COPY } from '../i18n/translations.ts';
import type { AnalyticsOverviewDTO, Locale, ReportListItemDTO } from '../shared/types.ts';
import { InteractiveMap } from './InteractiveMap.tsx';
import { StatusText } from './StatusText.tsx';
import type { AppRoute } from './TopNav.tsx';

interface LandingPageProps {
  onNavigate: (route: AppRoute, param?: string) => void;
}

const FAQ_ITEMS = [
  {
    qUz: 'Murojaat yuborgandan keyin u qanday tekshiriladi?',
    aUz: 'Har bir murojaatga noyob kuzatuv raqami (TM-YYYY-XXXXXX) beriladi. Moderator murojaatni tasdiqlagach, hudud va yo‘nalish bo‘yicha mas’ul xizmat tashkilotiga biriktiriladi.',
  },
  {
    qUz: 'Muammo hal etilganini qanday bilaman?',
    aUz: 'Mas’ul tashkilot ishni yakunlagach, hal etilganlik fotosuratlarini yuklaydi va sizga tizim ichida hamda email orqali bildirishnoma yuboriladi. Agar muammo to‘liq hal bo‘lmagan bo‘lsa, murojaatni qayta ochishni so‘rashingiz mumkin.',
  },
  {
    qUz: 'Qaysi holatlarda murojaatimni tahrirlashim yoki qaytarib olishim mumkin?',
    aUz: 'Murojaat hali "Yuborildi" yoki "Moderatsiyada" holatida bo‘lganida muallif uni tahrirlashi yoki qaytarib olishi mumkin.',
  },
  {
    qUz: 'Xizmat tashkilotlari tizimga qanday ulanadi?',
    aUz: 'Shahar va tuman kommunal tashkilotlari platforma administratori tomonidan tizimga qo‘shiladi va ularga maxsus tashkilot operatori ishchi maydoni ajratiladi.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigate }) => {
  const { locale, setLocale, theme, toggleTheme, meta } = useAppContext();
  const copy = UI_COPY[locale];

  const [analytics, setAnalytics] = useState<AnalyticsOverviewDTO | null>(null);
  const [recentReports, setRecentReports] = useState<ReportListItemDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [aRes, rRes] = await Promise.all([
          fetch('/api/analytics/overview'),
          fetch('/api/reports?limit=6&sort=newest'),
        ]);
        if (!active) return;
        if (aRes.ok) {
          setAnalytics((await aRes.json()) as AnalyticsOverviewDTO);
        }
        if (rRes.ok) {
          const rData = (await rRes.json()) as { items: ReportListItemDTO[] };
          setRecentReports(rData.items);
        }
      } catch (err) {
        console.error('Landing data load error:', err);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAF9] dark:bg-[#0B0F0E] text-slate-900 dark:text-slate-100">
      {/* Hero Section */}
      <section className="mx-auto max-w-[1360px] px-6 pt-12 pb-10">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
              {copy.hero.eyebrow}
            </p>
            <h1
              className="font-display font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08]"
              style={{ fontSize: 'clamp(2.25rem, 3.8vw, 3.5rem)', textWrap: 'balance' }}
            >
              {copy.hero.headline}
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
              {copy.hero.subtext}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('submit')}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap"
              >
                <span>{copy.hero.primaryCta}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('map')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-[#2A3934] bg-white dark:bg-[#131A18] px-5 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 transition-colors hover:bg-slate-50 dark:hover:bg-[#19221F] whitespace-nowrap"
              >
                {copy.hero.secondaryCta}
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[300px] lg:min-h-[420px] overflow-hidden rounded-2xl border border-slate-200 dark:border-[#1F2B27] bg-emerald-950">
              <img
                src="/src/assets/images/hero_tashkent_neighborhood_1796991581465.jpg"
                alt="Toshkentdagi obod va toza mahalla ko‘chasi"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-4 text-white">
                <div>
                  <p className="text-xs font-medium text-emerald-300">
                    14 ta hudud · {meta.categories.length || 9} ta muammo yo‘nalishi
                  </p>
                  <p className="mt-1 text-base font-semibold">
                    O‘zbekiston bo‘ylab shaffof mahalla monitoringi
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Full-width 4-column real database KPI strip below hero split */}
        <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4 border-y border-slate-200 dark:border-[#1F2B27] py-6">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {copy.stats.totalReports}
            </p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {loading ? '—' : analytics?.totalReports ?? 0}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {copy.stats.resolvedReports}
            </p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              {loading ? '—' : analytics?.resolvedReports ?? 0}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {copy.stats.resolutionRate}
            </p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {loading
                ? '—'
                : analytics && analytics.resolutionRatePercent !== null
                  ? `${analytics.resolutionRatePercent}%`
                  : copy.stats.unavailable}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {copy.stats.avgResolution}
            </p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {loading
                ? '—'
                : analytics && analytics.avgResolutionHours !== null
                  ? `${analytics.avgResolutionHours} ${copy.stats.hoursUnit}`
                  : copy.stats.unavailable}
            </p>
          </div>
        </div>
      </section>

      {/* Recent Neighborhood Reports + Interactive Map Preview */}
      <section className="mx-auto max-w-[1360px] px-6 py-12">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-6">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {copy.sections.recentTitle}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('explorer')}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
              >
                Barchasi →
              </button>
            </div>

            {recentReports.length === 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-6 space-y-4">
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {copy.sections.recentEmpty}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('submit')}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  {copy.hero.primaryCta}
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-[#1F2B27] rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18]">
                {recentReports.map((rep) => (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => onNavigate('detail', rep.trackingNumber)}
                    className="block w-full p-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-[#18221F]"
                  >
                    <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono">{rep.trackingNumber}</span>
                      <StatusText status={rep.status} locale={locale} />
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white line-clamp-1">
                      {rep.title}
                    </h3>
                    <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{getLocalizedName(rep.category, locale)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{rep.district.nameUz}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {copy.sections.mapTitle}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {copy.sections.mapSub}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('map')}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
              >
                Kattalashtirish →
              </button>
            </div>
            <InteractiveMap
              reports={recentReports}
              locale={locale}
              mode="explorer"
              onSelectReport={(r) => onNavigate('detail', r.trackingNumber)}
              heightClass="h-[380px]"
            />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="border-y border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#101614] py-14">
        <div className="mx-auto max-w-[1360px] px-6">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {copy.sections.howTitle}
          </h2>
          <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                num: '01.',
                title: 'Muammoni belgilang',
                desc: 'Toifa tanlang, rasm yuklang va xaritada aniq koordinatani ko‘rsating. Tizim yaqin atrofdagi takroriy xabarlarni tekshiradi.',
              },
              {
                num: '02.',
                title: 'Moderatsiya va tasdiq',
                desc: 'Moderatorlar murojaatni ko‘rib chiqadi, haqiqiyligini tasdiqlaydi va mas’ul xizmat tashkilotiga yo‘naltiradi.',
              },
              {
                num: '03.',
                title: 'Tashkilot ijrosi',
                desc: 'Mas’ul tashkilot muammoni ijroga oladi, jarayon haqida rasmiy izoh qoldiradi va bajarilgan ish fotosini yuklaydi.',
              },
              {
                num: '04.',
                title: 'Fuqaro nazorati',
                desc: 'Muallif sifatni baholaydi yoki muammo hal etilmagan bo‘lsa, murojaatni qayta ochishni so‘raydi.',
              },
            ].map((step) => (
              <div
                key={step.num}
                className="space-y-2 border-t border-slate-200 dark:border-[#1F2B27] pt-5"
              >
                <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  {step.num}
                </span>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {step.title}
                </h3>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits for citizens & organizations */}
      <section className="mx-auto max-w-[1360px] px-6 py-14 space-y-12">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 overflow-hidden rounded-2xl border border-slate-200 dark:border-[#1F2B27] bg-slate-100 dark:bg-[#131A18]">
            <img
              src="/src/assets/images/mahalla_street_clean_1796991580054.jpg"
              alt="Toza mahalla ko‘chasi va piyodalar yo‘lagi"
              referrerPolicy="no-referrer"
              className="h-full w-full min-h-[260px] object-cover"
            />
          </div>
          <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {copy.sections.benefitsCitizensTitle}
            </h2>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Noyob kuzatuv raqami
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                  Har bir murojaat tarixi, mas’ul tashkilot va muddatlar shaxsiy kabinetda saqlanadi.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Natija fotosurati va qayta ochish
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                  Hal etilgan ishlar bo‘yicha fotohisobotni ko‘ring va sifatni 1–5 ball bilan baholang.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 order-2 lg:order-1 flex flex-col justify-center space-y-5">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {copy.sections.benefitsOrgsTitle}
            </h2>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Aniq ish navbati va muddatlar
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                  Tashkilot operatorlari faqat o‘ziga biriktirilgan topshiriqlarni ko‘radi va ijroni boshqaradi.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Tumanlar kesimida tahlil
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                  Eng ko‘p uchraydigan muammolar va o‘rtacha hal etish vaqti orqali resurslarni to‘g‘ri taqsimlang.
                </p>
              </div>
            </div>
          </div>
          <div className="lg:col-span-5 order-1 lg:order-2 overflow-hidden rounded-2xl border border-slate-200 dark:border-[#1F2B27] bg-slate-100 dark:bg-[#131A18]">
            <img
              src="/src/assets/images/municipal_service_team_1796991579621.jpg"
              alt="Kommunal xizmat mutaxassislari ko‘cha yoritish tizimini ta’mirlamoqda"
              referrerPolicy="no-referrer"
              className="h-full w-full min-h-[260px] object-cover"
            />
          </div>
        </div>
      </section>

      {/* Aerial Showcase + FAQ */}
      <section className="border-t border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#101614] py-14">
        <div className="mx-auto max-w-[1360px] px-6 grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-[#1F2B27]">
              <img
                src="/src/assets/images/uzbekistan_civic_aerial_1796991581133.jpg"
                alt="O‘zbekiston shahri yashil bog‘lari va obod mahallalari"
                referrerPolicy="no-referrer"
                className="aspect-video w-full object-cover"
              />
            </div>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              TozaMahalla O‘zbekistonning barcha 14 ta ma’muriy hududida mahalla infratuzilmasini raqamli monitoring qilish uchun loyihalashtirilgan.
            </p>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {copy.sections.faqTitle}
            </h2>
            <div className="divide-y divide-slate-200 dark:divide-[#1F2B27] rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#131A18]">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.qUz} className="p-4">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 text-left text-sm font-semibold text-slate-900 dark:text-white"
                    >
                      <span>{item.qUz}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                        {item.aUz}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer with Locale & Theme controls */}
      <footer className="border-t border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] py-8">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-6 px-6 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
              TozaMahalla
            </span>
            <span>© {new Date().getFullYear()} O‘zbekiston mahallalari monitoring platformasi</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="inline-flex items-center gap-1.5">
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              {(['uz', 'ru', 'en'] as Locale[]).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setLocale(loc)}
                  className={`rounded px-2 py-1 font-medium uppercase transition-colors ${
                    locale === loc
                      ? 'bg-emerald-700 text-white'
                      : 'hover:bg-slate-200 dark:hover:bg-[#19221F]'
                  }`}
                >
                  {loc}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#19221F]"
            >
              {theme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              <span>{theme === 'light' ? 'Qorong‘i mavzu' : 'Yorug‘ mavzu'}</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
