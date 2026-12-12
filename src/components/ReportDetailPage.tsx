import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ImagePlus, MessageSquare, Star } from 'lucide-react';
import { useAppContext } from '../context/AppContext.tsx';
import { getLocalizedName, ROLE_LABELS, STATUS_LABELS } from '../i18n/translations.ts';
import { authFetch, getActiveBearerToken } from '../lib/firebase.ts';
import { canUserEditReport, canUserWithdrawReport } from '../lib/workflow.ts';
import type { ReportDetailDTO, ReportStatus } from '../shared/types.ts';
import { InteractiveMap } from './InteractiveMap.tsx';
import { StatusText } from './StatusText.tsx';
import type { AppRoute } from './TopNav.tsx';

interface ReportDetailPageProps {
  identifier: string;
  onNavigate: (route: AppRoute, param?: string) => void;
}

export const ReportDetailPage: React.FC<ReportDetailPageProps> = ({ identifier, onNavigate }) => {
  const { locale, user, meta } = useAppContext();
  const [report, setReport] = useState<ReportDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Comment state
  const [commentBody, setCommentBody] = useState('');
  const [isInternal, setIsInternal] = useState(false);

  // Moderator / Org controls
  const [nextStatus, setNextStatus] = useState<ReportStatus>('approved');
  const [statusReason, setStatusReason] = useState('');
  const [assignOrgId, setAssignOrgId] = useState<string>('');
  const [assignNotes, setAssignNotes] = useState('');

  // Citizen edit mode
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editAddress, setEditAddress] = useState('');

  // Citizen feedback
  const [rating, setRating] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [reopenRequested, setReopenRequested] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getActiveBearerToken();
      const res = await fetch(`/api/reports/${encodeURIComponent(identifier)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || 'Murojaat topilmadi.');
      }
      const data = (await res.json()) as { report: ReportDetailDTO };
      setReport(data.report);
      setEditTitle(data.report.title);
      setEditDescription(data.report.description);
      setEditAddress(data.report.address);
      if (meta.organizations[0] && !assignOrgId) {
        setAssignOrgId(String(meta.organizations[0].id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yuklashda xatolik.');
    } finally {
      setLoading(false);
    }
  }, [identifier, meta.organizations, assignOrgId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  if (loading) {
    return (
      <div className="mx-auto max-w-[1200px] px-6 py-12">
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18]" />
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="mx-auto max-w-xl px-6 py-16 text-center space-y-4">
        <p className="text-sm text-red-600 dark:text-red-400">{error || 'Murojaat topilmadi.'}</p>
        <button
          type="button"
          onClick={() => onNavigate('explorer')}
          className="rounded-lg border border-slate-200 dark:border-[#1F2B27] px-4 py-2 text-xs font-semibold"
        >
          Muammolar ro‘yxatiga qaytish
        </button>
      </div>
    );
  }

  const isModerator = user?.roleSlug === 'moderator' || user?.roleSlug === 'super_admin';
  const isAssignedOrg =
    user?.roleSlug === 'org_operator' &&
    report.assignedOrganization !== null &&
    user.organizations.some((o) => o.id === report.assignedOrganization?.id);

  const canEdit =
    user !== null &&
    canUserEditReport({
      role: user.roleSlug,
      userId: user.id,
      authorId: report.authorId,
      status: report.status,
    });

  const canWithdraw =
    user !== null &&
    canUserWithdrawReport({
      role: user.roleSlug,
      userId: user.id,
      authorId: report.authorId,
      status: report.status,
    });

  const handleStatusChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionMessage(null);
    const res = await authFetch(`/api/reports/${report.id}/status`, {
      method: 'POST',
      body: JSON.stringify({ toStatus: nextStatus, reason: statusReason }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || 'Holatni yangilab bo‘lmadi.');
      return;
    }
    setStatusReason('');
    setActionMessage('Murojaat holati yangilandi.');
    await loadDetail();
  };

  const handleAssignOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignOrgId) return;
    const res = await authFetch(`/api/reports/${report.id}/assign`, {
      method: 'POST',
      body: JSON.stringify({ organizationId: Number(assignOrgId), notes: assignNotes }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || 'Tashkilotga biriktirib bo‘lmadi.');
      return;
    }
    setAssignNotes('');
    setActionMessage('Mas’ul tashkilot biriktirildi.');
    await loadDetail();
  };

  const handleResolutionUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    const formData = new FormData();
    formData.append('imageType', 'resolution');
    for (const f of files) formData.append('images', f);
    const res = await authFetch(`/api/reports/${report.id}/images`, {
      method: 'POST',
      body: formData,
    });
    if (res.ok) {
      setActionMessage('Natija fotosuratlari yuklandi.');
      await loadDetail();
    } else {
      const d = await res.json();
      setError(d.error || 'Rasm yuklanmadi.');
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    const res = await authFetch(`/api/reports/${report.id}/comments`, {
      method: 'POST',
      body: JSON.stringify({
        body: commentBody,
        isInternal: (isModerator || isAssignedOrg) && isInternal,
        isOfficial: Boolean(isModerator || isAssignedOrg),
      }),
    });
    if (res.ok) {
      setCommentBody('');
      setIsInternal(false);
      await loadDetail();
    } else {
      const d = await res.json();
      setError(d.error || 'Izoh qo‘shilmadi.');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch(`/api/reports/${report.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        title: editTitle,
        description: editDescription,
        address: editAddress,
      }),
    });
    if (res.ok) {
      setEditing(false);
      setActionMessage('Murojaat tahrirlandi.');
      await loadDetail();
    } else {
      const d = await res.json();
      setError(d.error || 'Tahrirlashda xatolik.');
    }
  };

  const handleWithdraw = async () => {
    const res = await authFetch(`/api/reports/${report.id}`, { method: 'DELETE' });
    if (res.ok) {
      onNavigate('citizen');
    } else {
      const d = await res.json();
      setError(d.error || 'Murojaatni qaytarib olib bo‘lmadi.');
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch(`/api/reports/${report.id}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ rating, comment: feedbackComment, reopenRequested }),
    });
    if (res.ok) {
      setFeedbackComment('');
      setReopenRequested(false);
      setActionMessage('Fikr-mulohazangiz saqlandi.');
      await loadDetail();
    } else {
      const d = await res.json();
      setError(d.error || 'Baholashni saqlab bo‘lmadi.');
    }
  };

  const initialImages = report.images.filter((i) => i.imageType === 'initial');
  const resolutionImages = report.images.filter((i) => i.imageType === 'resolution');

  return (
    <div className="mx-auto max-w-[1280px] px-6 py-10 space-y-6">
      <button
        type="button"
        onClick={() => onNavigate('explorer')}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-700"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Muammolar ro‘yxatiga qaytish</span>
      </button>

      {actionMessage && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-3.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {actionMessage}
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-6">
          {/* Primary Report Card */}
          <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {report.trackingNumber}
                </span>
                <span aria-hidden="true">·</span>
                <span>{getLocalizedName(report.category, locale)}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {new Date(report.createdAt).toLocaleString('uz-UZ')}
                </span>
              </div>
              <StatusText status={report.status} locale={locale} />
            </div>

            {editing ? (
              <form onSubmit={handleSaveEdit} className="space-y-4">
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-sm"
                />
                <textarea
                  rows={4}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-sm"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Saqlash
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="rounded-lg border border-slate-200 dark:border-[#1F2B27] px-4 py-2 text-xs font-semibold"
                  >
                    Bekor qilish
                  </button>
                </div>
              </form>
            ) : (
              <>
                <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {report.title}
                </h1>
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line">
                  {report.description}
                </p>
                <div className="grid grid-cols-1 gap-3 border-t border-slate-100 dark:border-[#1F2B27] pt-4 text-xs sm:grid-cols-3">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Hudud</span>
                    <p className="mt-0.5 font-medium text-slate-900 dark:text-white">
                      {report.region.nameUz}, {report.district.nameUz}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Manzil</span>
                    <p className="mt-0.5 font-medium text-slate-900 dark:text-white">
                      {report.address}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Mas’ul tashkilot</span>
                    <p className="mt-0.5 font-medium text-slate-900 dark:text-white">
                      {report.assignedOrganization?.name || 'Hali biriktirilmagan'}
                    </p>
                  </div>
                </div>
              </>
            )}

            {(canEdit || canWithdraw) && !editing && (
              <div className="flex flex-wrap gap-3 border-t border-slate-100 dark:border-[#1F2B27] pt-4">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="rounded-lg border border-slate-200 dark:border-[#1F2B27] px-3.5 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-[#19221F]"
                  >
                    Tahrirlash
                  </button>
                )}
                {canWithdraw && (
                  <button
                    type="button"
                    onClick={handleWithdraw}
                    className="rounded-lg border border-red-200 dark:border-red-900/50 px-3.5 py-1.5 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    Murojaatni qaytarib olish
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Photos Section */}
          {(initialImages.length > 0 || resolutionImages.length > 0) && (
            <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-6 space-y-5">
              {initialImages.length > 0 && (
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Muammo fotosuratlari ({initialImages.length})
                  </h2>
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {initialImages.map((img) => (
                      <a
                        key={img.id}
                        href={img.url}
                        target="_blank"
                        rel="noreferrer"
                        className="aspect-[4/3] overflow-hidden rounded-lg border border-slate-200 dark:border-[#1F2B27]"
                      >
                        <img
                          src={img.url}
                          alt={img.fileName}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {resolutionImages.length > 0 && (
                <div>
                  <h2 className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                    Hal etilganlik tasdiq fotosuratlari ({resolutionImages.length})
                  </h2>
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {resolutionImages.map((img) => (
                      <a
                        key={img.id}
                        href={img.url}
                        target="_blank"
                        rel="noreferrer"
                        className="aspect-[4/3] overflow-hidden rounded-lg border border-emerald-200 dark:border-emerald-900"
                      >
                        <img
                          src={img.url}
                          alt={img.fileName}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Citizen Feedback & Reopen */}
          {user && user.id === report.authorId && report.status === 'resolved' && (
            <form
              onSubmit={handleFeedbackSubmit}
              className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-6 space-y-4"
            >
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Bajarilgan ishni baholash
              </h2>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n)}
                    className={`p-1.5 rounded ${
                      n <= rating ? 'text-amber-500' : 'text-slate-300 dark:text-slate-600'
                    }`}
                  >
                    <Star className="h-5 w-5 fill-current" />
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={feedbackComment}
                onChange={(e) => setFeedbackComment(e.target.value)}
                placeholder="Sifat bo‘yicha fikringiz..."
                className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-sm"
              />
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={reopenRequested}
                  onChange={(e) => setReopenRequested(e.target.checked)}
                />
                <span>Muammo to‘liq hal bo‘lmagan — murojaatni qayta ochishni so‘rayman</span>
              </label>
              <button
                type="submit"
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                Bahoni yuborish
              </button>
            </form>
          )}

          {/* Comments */}
          <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-emerald-600" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Izohlar ({report.comments.length})
              </h2>
            </div>

            {report.comments.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">Hozircha izohlar yo‘q.</p>
            ) : (
              <div className="space-y-3">
                {report.comments.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded-lg border p-3.5 text-sm ${
                      c.isInternal
                        ? 'border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20'
                        : 'border-slate-100 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        <strong className="text-slate-800 dark:text-slate-200">{c.authorName}</strong> ·{' '}
                        {ROLE_LABELS[locale][c.authorRole]}
                        {c.isOfficial ? ' · Rasmiy javob' : ''}
                        {c.isInternal ? ' · Ichki eslatma' : ''}
                      </span>
                      <span className="font-mono tabular-nums">
                        {new Date(c.createdAt).toLocaleString('uz-UZ')}
                      </span>
                    </div>
                    <p className="mt-1.5 text-slate-700 dark:text-slate-200">{c.body}</p>
                  </div>
                ))}
              </div>
            )}

            {user && (
              <form onSubmit={handleAddComment} className="space-y-3 border-t border-slate-100 dark:border-[#1F2B27] pt-4">
                <textarea
                  rows={2}
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Izoh yozing..."
                  className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-sm"
                />
                {(isModerator || isAssignedOrg) && (
                  <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={isInternal}
                      onChange={(e) => setIsInternal(e.target.checked)}
                    />
                    <span>Ichki xizmat eslatmasi (fuqarolarga ko‘rinmaydi)</span>
                  </label>
                )}
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 dark:bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  Izoh yuborish
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Right Sidebar: Location, Moderation / Org Controls, Timeline */}
        <div className="lg:col-span-4 space-y-6">
          <InteractiveMap
            locale={locale}
            mode="explorer"
            reports={[report]}
            center={[report.latitude, report.longitude]}
            zoom={15}
            heightClass="h-[260px]"
          />

          {(isModerator || isAssignedOrg) && (
            <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-5 space-y-5">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Boshqaruv va ijro
              </h2>

              <form onSubmit={handleStatusChange} className="space-y-3">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Holatni o‘zgartirish
                </label>
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as ReportStatus)}
                  className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-xs"
                >
                  {(isModerator
                    ? ['approved', 'in_progress', 'resolved', 'rejected', 'reopened']
                    : ['in_progress', 'resolved']
                  ).map((st) => (
                    <option key={st} value={st}>
                      {STATUS_LABELS[locale][st as ReportStatus]}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  placeholder="Sabab yoki izoh..."
                  className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="w-full rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white"
                >
                  Holatni saqlash
                </button>
              </form>

              {isModerator && (
                <form onSubmit={handleAssignOrg} className="space-y-3 border-t border-slate-100 dark:border-[#1F2B27] pt-4">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Tashkilotga biriktirish
                  </label>
                  <select
                    value={assignOrgId}
                    onChange={(e) => setAssignOrgId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-xs"
                  >
                    {meta.organizations.map((org) => (
                      <option key={org.id} value={org.id}>
                        {org.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={assignNotes}
                    onChange={(e) => setAssignNotes(e.target.value)}
                    placeholder="Ijro ko‘rsatmasi..."
                    className="w-full rounded-lg border border-slate-200 dark:border-[#1F2B27] bg-[#F8FAF9] dark:bg-[#0B0F0E] px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-slate-900 dark:bg-emerald-600 px-3 py-2 text-xs font-semibold text-white"
                  >
                    Biriktirish
                  </button>
                </form>
              )}

              <div className="border-t border-slate-100 dark:border-[#1F2B27] pt-4">
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-emerald-500/60 px-3 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <ImagePlus className="h-4 w-4" />
                  <span>Natija fotosuratini yuklash</span>
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleResolutionUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Status History */}
          <div className="rounded-xl border border-slate-200 dark:border-[#1F2B27] bg-white dark:bg-[#131A18] p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Holat tarixi
            </h2>
            <div className="space-y-3">
              {report.history.map((h) => (
                <div
                  key={h.id}
                  className="border-b border-slate-100 dark:border-[#1F2B27] pb-2.5 last:border-0 last:pb-0 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {STATUS_LABELS[locale][h.toStatus]}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {new Date(h.createdAt).toLocaleDateString('uz-UZ')}
                    </span>
                  </div>
                  <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                    {h.changedByName} · {ROLE_LABELS[locale][h.changedByRole]}
                  </p>
                  {h.reason && (
                    <p className="mt-1 text-slate-700 dark:text-slate-300">{h.reason}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
