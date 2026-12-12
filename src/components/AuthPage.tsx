import React, { useState } from 'react';
import { useAppContext } from '../context/AppContext.tsx';
import { signInWithGoogle } from '../lib/firebase.ts';
import type { AppRoute } from './TopNav.tsx';

interface AuthPageProps {
  onNavigate: (route: AppRoute) => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({ onNavigate }) => {
  const { refreshSession } = useAppContext();
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetRequested, setResetRequested] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      const cred = await signInWithGoogle();
      const idToken = await cred.user.getIdToken();
      await refreshSession(idToken);
      onNavigate('citizen');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google orqali kirishda xatolik.');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register'
          ? { fullName, email, phone, password }
          : { email, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Amal bajarilmadi.');
      }

      await refreshSession(data.token as string);
      const roleSlug = data.user?.roleSlug;
      if (roleSlug === 'super_admin' || roleSlug === 'moderator') {
        onNavigate('admin');
      } else if (roleSlug === 'org_operator') {
        onNavigate('organization');
      } else {
        onNavigate('citizen');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xatolik yuz berdi.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/request-password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Xatolik');
      setInfo(d.message);
      setResetRequested(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xatolik.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetToken, newPassword }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Tiklashda xatolik');
      setInfo('Parolingiz yangilandi. Endi tizimga kirishingiz mumkin.');
      setMode('login');
      setResetRequested(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xatolik.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-6 py-14">
      <div className="rounded-2xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-7 space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {mode === 'login'
              ? 'TozaMahalla tizimiga kirish'
              : mode === 'register'
                ? 'Ro‘yxatdan o‘tish'
                : 'Parolni tiklash'}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Murojaat yuborish va jarayonni kuzatish uchun hisobingizga kiring.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-slate-300 dark:border-[#2A3934] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-4 py-2.5 text-sm font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#18221F]"
        >
          <span>Google orqali kirish</span>
        </button>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-slate-200 dark:border-[#1F2B27]" />
          <span className="mx-3 text-[11px] font-medium text-slate-400">yoki email orqali</span>
          <div className="flex-grow border-t border-slate-200 dark:border-[#1F2B27]" />
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
        {info && (
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs text-emerald-800 dark:text-emerald-300">
            {info}
          </div>
        )}

        {mode === 'reset' ? (
          resetRequested ? (
            <form onSubmit={handleConfirmReset} className="space-y-4">
              <input
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                placeholder="Tiklash kodi (token)"
                className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3.5 py-2.5 text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Yangi parol (kamida 8 ta belgi)"
                className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3.5 py-2.5 text-sm"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-emerald-700 py-2.5 text-sm font-semibold text-white"
              >
                Parolni yangilash
              </button>
            </form>
          ) : (
            <form onSubmit={handleRequestReset} className="space-y-4">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email manzilingiz"
                className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3.5 py-2.5 text-sm"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-emerald-700 py-2.5 text-sm font-semibold text-white"
              >
                Tiklash so‘rovini yuborish
              </button>
            </form>
          )
        ) : (
          <form onSubmit={handleEmailAuth} className="space-y-4">
            {mode === 'register' && (
              <>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="To‘liq ismingiz"
                  className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3.5 py-2.5 text-sm"
                />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Telefon (+998 90 123 45 67)"
                  className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3.5 py-2.5 text-sm"
                />
              </>
            )}
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email manzilingiz"
              className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3.5 py-2.5 text-sm"
            />
            <input
              type="password"
              required
              minLength={mode === 'register' ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Parol"
              className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3.5 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-emerald-700 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {loading
                ? 'Kutilmoqda...'
                : mode === 'register'
                  ? 'Hisob yaratish'
                  : 'Tizimga kirish'}
            </button>
          </form>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-[#1F2B27] pt-4 text-xs text-slate-600 dark:text-slate-400">
          {mode !== 'register' ? (
            <button type="button" onClick={() => setMode('register')} className="hover:underline">
              Ro‘yxatdan o‘tish
            </button>
          ) : (
            <button type="button" onClick={() => setMode('login')} className="hover:underline">
              Hisobingiz bormi? Kirish
            </button>
          )}
          {mode !== 'reset' ? (
            <button type="button" onClick={() => setMode('reset')} className="hover:underline">
              Parolni unutdingizmi?
            </button>
          ) : (
            <button type="button" onClick={() => setMode('login')} className="hover:underline">
              Kirishga qaytish
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
