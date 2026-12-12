import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useAppContext } from '../context/AppContext.tsx';
import { UI_COPY } from '../i18n/translations.ts';

export type AppRoute =
  | 'landing'
  | 'explorer'
  | 'map'
  | 'analytics'
  | 'submit'
  | 'detail'
  | 'auth'
  | 'citizen'
  | 'admin'
  | 'organization';

interface TopNavProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute, param?: string) => void;
}

export const TopNav: React.FC<TopNavProps> = ({ activeRoute, onNavigate }) => {
  const { locale, user } = useAppContext();
  const [mobileOpen, setMobileOpen] = useState(false);
  const copy = UI_COPY[locale].nav;

  const workspaceRoute: AppRoute =
    user?.roleSlug === 'super_admin' || user?.roleSlug === 'moderator'
      ? 'admin'
      : user?.roleSlug === 'org_operator'
        ? 'organization'
        : 'citizen';

  const handleLink = (r: AppRoute) => {
    setMobileOpen(false);
    onNavigate(r);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-[#1F2B27] bg-white/95 dark:bg-[#0B0F0E]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-8 px-6 py-3.5">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleLink('landing')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded"
        >
          TozaMahalla
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Asosiy navigatsiya"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300"
        >
          <button
            type="button"
            onClick={() => handleLink('explorer')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-emerald-700 dark:hover:text-emerald-400 ${
              activeRoute === 'explorer'
                ? 'text-emerald-700 dark:text-emerald-400 underline underline-offset-8 decoration-2'
                : ''
            }`}
          >
            {copy.explorer}
          </button>
          <button
            type="button"
            onClick={() => handleLink('map')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-emerald-700 dark:hover:text-emerald-400 ${
              activeRoute === 'map'
                ? 'text-emerald-700 dark:text-emerald-400 underline underline-offset-8 decoration-2'
                : ''
            }`}
          >
            {copy.map}
          </button>
          <button
            type="button"
            onClick={() => handleLink('analytics')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-emerald-700 dark:hover:text-emerald-400 ${
              activeRoute === 'analytics'
                ? 'text-emerald-700 dark:text-emerald-400 underline underline-offset-8 decoration-2'
                : ''
            }`}
          >
            {copy.analytics}
          </button>
          <button
            type="button"
            onClick={() => handleLink(user ? workspaceRoute : 'auth')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-emerald-700 dark:hover:text-emerald-400 ${
              activeRoute === 'citizen' ||
              activeRoute === 'admin' ||
              activeRoute === 'organization' ||
              activeRoute === 'auth'
                ? 'text-emerald-700 dark:text-emerald-400 underline underline-offset-8 decoration-2'
                : ''
            }`}
          >
            {user ? copy.workspace : copy.signIn}
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleLink('submit')}
            className="hidden sm:inline-flex items-center justify-center rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            {copy.reportCta}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Menyuni ochish"
            className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-[#1F2B27] text-slate-700 dark:text-slate-200"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#0B0F0E] px-6 py-4 space-y-3">
          <button
            type="button"
            onClick={() => handleLink('explorer')}
            className="block w-full text-left py-2 text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            {copy.explorer}
          </button>
          <button
            type="button"
            onClick={() => handleLink('map')}
            className="block w-full text-left py-2 text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            {copy.map}
          </button>
          <button
            type="button"
            onClick={() => handleLink('analytics')}
            className="block w-full text-left py-2 text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            {copy.analytics}
          </button>
          <button
            type="button"
            onClick={() => handleLink(user ? workspaceRoute : 'auth')}
            className="block w-full text-left py-2 text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            {user ? copy.workspace : copy.signIn}
          </button>
          <button
            type="button"
            onClick={() => handleLink('submit')}
            className="block w-full rounded-lg bg-emerald-700 px-4 py-2.5 text-center text-sm font-semibold text-white"
          >
            {copy.reportCta}
          </button>
        </div>
      )}
    </header>
  );
};
