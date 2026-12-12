import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  categories,
  districts,
  feedback,
  organizations,
  regions,
  reportAssignments,
  reportComments,
  reportImages,
  reports,
  reportStatusHistory,
  roles,
  users,
} from '../db/schema.ts';
import {
  canTransitionStatus,
  canUserEditReport,
  canUserWithdrawReport,
  formatTrackingNumber,
  haversineDistanceMeters,
} from '../lib/workflow.ts';
import type { AuthenticatedUser } from '../middleware/auth.ts';
import type {
  ReportDetailDTO,
  ReportListItemDTO,
  ReportPriority,
  ReportStatus,
  RoleSlug,
} from '../shared/types.ts';
import { recordAuditLog } from './audit.ts';
import {
  createNotification,
  notifyModerators,
  notifyOrganizationOperators,
} from './notifications.ts';

export interface ListReportsFilters {
  search?: string;
  categoryId?: number;
  regionId?: number;
  districtId?: number;
  status?: ReportStatus;
  sort?: 'newest' | 'oldest' | 'priority';
  page?: number;
  limit?: number;
  mineOnly?: boolean;
  orgScopeOnly?: boolean;
  includeAllVisibility?: boolean;
}

export async function findPotentialDuplicates(params: {
  categoryId: number;
  latitude: number;
  longitude: number;
  radiusMeters?: number;
}) {
  const radius = params.radiusMeters ?? 150;
  try {
    const candidates = await db
      .select({
        id: reports.id,
        trackingNumber: reports.trackingNumber,
        title: reports.title,
        address: reports.address,
        status: reports.status,
        latitude: reports.latitude,
        longitude: reports.longitude,
        createdAt: reports.createdAt,
      })
      .from(reports)
      .where(
        and(
          eq(reports.categoryId, params.categoryId),
          ne(reports.status, 'resolved'),
          ne(reports.status, 'rejected'),
        ),
      )
      .orderBy(desc(reports.createdAt))
      .limit(100);

    return candidates
      .map((c) => ({
        ...c,
        distanceMeters: Math.round(
          haversineDistanceMeters(params.latitude, params.longitude, c.latitude, c.longitude),
        ),
      }))
      .filter((c) => c.distanceMeters <= radius)
      .sort((a, b) => a.distanceMeters - b.distanceMeters)
      .slice(0, 5);
  } catch (error) {
    console.error('Duplicate detection query error:', error);
    throw new Error('Takroriy murojaatlarni tekshirishda xatolik.', { cause: error });
  }
}

export async function createReportRecord(params: {
  author: AuthenticatedUser;
  input: {
    title: string;
    categoryId: number;
    regionId: number;
    districtId: number;
    description: string;
    address: string;
    additionalInfo?: string;
    latitude: number;
    longitude: number;
    priority: ReportPriority;
    isPublic: boolean;
    isDuplicateOfId?: number | null;
  };
  ipAddress?: string | null;
}) {
  const { author, input, ipAddress } = params;

  try {
    const created = await db.transaction(async (tx) => {
      const tempTracking = `TM-TMP-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
      const [inserted] = await tx
        .insert(reports)
        .values({
          trackingNumber: tempTracking,
          authorId: author.id,
          categoryId: input.categoryId,
          regionId: input.regionId,
          districtId: input.districtId,
          title: input.title,
          description: input.description,
          address: input.address,
          additionalInfo: input.additionalInfo || null,
          latitude: input.latitude,
          longitude: input.longitude,
          status: 'pending_moderation',
          priority: input.priority,
          isPublic: input.isPublic,
          isDuplicateOfId: input.isDuplicateOfId ?? null,
        })
        .returning();

      const trackingNumber = formatTrackingNumber(inserted.id, inserted.createdAt);
      const [finalReport] = await tx
        .update(reports)
        .set({ trackingNumber })
        .where(eq(reports.id, inserted.id))
        .returning();

      await tx.insert(reportStatusHistory).values([
        {
          reportId: finalReport.id,
          changedById: author.id,
          fromStatus: null,
          toStatus: 'submitted',
          reason: 'Fuqaro tomonidan yuborildi',
        },
        {
          reportId: finalReport.id,
          changedById: author.id,
          fromStatus: 'submitted',
          toStatus: 'pending_moderation',
          reason: 'Avtomatik moderatsiya navbatiga yuborildi',
        },
      ]);

      return finalReport;
    });

    await createNotification({
      userId: author.id,
      reportId: created.id,
      type: 'report_submitted',
      title: `Murojaat qabul qilindi: ${created.trackingNumber}`,
      message: `"${created.title}" murojaatingiz moderatsiya navbatiga qo‘yildi.`,
    });

    await notifyModerators({
      reportId: created.id,
      title: `Yangi murojaat: ${created.trackingNumber}`,
      message: `"${created.title}" moderatsiya kutmoqda.`,
    });

    await recordAuditLog({
      actorId: author.id,
      action: 'report.created',
      entityType: 'report',
      entityId: created.id,
      metadata: { trackingNumber: created.trackingNumber, categoryId: input.categoryId },
      ipAddress,
    });

    return created;
  } catch (error) {
    console.error('Create report failed:', error);
    throw new Error('Murojaatni saqlashda xatolik yuz berdi.', { cause: error });
  }
}

export async function listReports(
  filters: ListReportsFilters,
  viewer?: AuthenticatedUser,
): Promise<{ items: ReportListItemDTO[]; total: number; page: number; limit: number }> {
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(100, Math.max(1, filters.limit ?? 20));
  const offset = (page - 1) * limit;

  try {
    const conditions: SQL[] = [];

    const isPrivileged =
      viewer && (viewer.roleSlug === 'moderator' || viewer.roleSlug === 'super_admin');

    if (filters.mineOnly && viewer) {
      conditions.push(eq(reports.authorId, viewer.id));
    } else if (filters.orgScopeOnly && viewer) {
      if (viewer.organizationIds.length === 0) {
        return { items: [], total: 0, page, limit };
      }
      conditions.push(inArray(reports.assignedOrgId, viewer.organizationIds));
    } else if (!isPrivileged || !filters.includeAllVisibility) {
      if (viewer) {
        conditions.push(
          or(
            and(eq(reports.isPublic, true), ne(reports.status, 'rejected')),
            eq(reports.authorId, viewer.id),
          )!,
        );
      } else {
        conditions.push(and(eq(reports.isPublic, true), ne(reports.status, 'rejected'))!);
      }
    }

    if (filters.search) {
      const q = `%${filters.search.trim()}%`;
      conditions.push(
        or(
          ilike(reports.title, q),
          ilike(reports.address, q),
          ilike(reports.trackingNumber, q),
          ilike(reports.description, q),
        )!,
      );
    }
    if (filters.categoryId) conditions.push(eq(reports.categoryId, filters.categoryId));
    if (filters.regionId) conditions.push(eq(reports.regionId, filters.regionId));
    if (filters.districtId) conditions.push(eq(reports.districtId, filters.districtId));
    if (filters.status) conditions.push(eq(reports.status, filters.status));

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [{ total }] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(reports)
      .where(whereClause);

    const orderExpr =
      filters.sort === 'oldest'
        ? asc(reports.createdAt)
        : filters.sort === 'priority'
          ? desc(reports.priority)
          : desc(reports.createdAt);

    const rows = await db
      .select({
        report: reports,
        category: categories,
        region: regions,
        district: districts,
        authorName: users.fullName,
        orgId: organizations.id,
        orgName: organizations.name,
        orgSlug: organizations.slug,
      })
      .from(reports)
      .innerJoin(categories, eq(reports.categoryId, categories.id))
      .innerJoin(regions, eq(reports.regionId, regions.id))
      .innerJoin(districts, eq(reports.districtId, districts.id))
      .innerJoin(users, eq(reports.authorId, users.id))
      .leftJoin(organizations, eq(reports.assignedOrgId, organizations.id))
      .where(whereClause)
      .orderBy(orderExpr)
      .limit(limit)
      .offset(offset);

    const reportIds = rows.map((r) => r.report.id);
    const imagesByReport = new Map<number, ReportListItemDTO['images']>();

    if (reportIds.length > 0) {
      const imgs = await db
        .select()
        .from(reportImages)
        .where(inArray(reportImages.reportId, reportIds))
        .orderBy(asc(reportImages.createdAt));
      for (const img of imgs) {
        const list = imagesByReport.get(img.reportId) ?? [];
        list.push({
          id: img.id,
          imageType: img.imageType as 'initial' | 'resolution',
          fileName: img.fileName,
          mimeType: img.mimeType,
          fileSize: img.fileSize,
          url: img.url,
          createdAt: img.createdAt.toISOString(),
        });
        imagesByReport.set(img.reportId, list);
      }
    }

    const items: ReportListItemDTO[] = rows.map((row) => ({
      id: row.report.id,
      trackingNumber: row.report.trackingNumber,
      title: row.report.title,
      description: row.report.description,
      address: row.report.address,
      latitude: row.report.latitude,
      longitude: row.report.longitude,
      status: row.report.status as ReportStatus,
      priority: row.report.priority as ReportPriority,
      isPublic: row.report.isPublic,
      category: {
        id: row.category.id,
        slug: row.category.slug,
        nameUz: row.category.nameUz,
        nameRu: row.category.nameRu,
        nameEn: row.category.nameEn,
        icon: row.category.icon,
        colorHex: row.category.colorHex,
        slaHours: row.category.slaHours,
        isActive: row.category.isActive,
        sortOrder: row.category.sortOrder,
      },
      region: {
        id: row.region.id,
        code: row.region.code,
        nameUz: row.region.nameUz,
        nameRu: row.region.nameRu,
        nameEn: row.region.nameEn,
        centerLat: row.region.centerLat,
        centerLng: row.region.centerLng,
      },
      district: {
        id: row.district.id,
        regionId: row.district.regionId,
        nameUz: row.district.nameUz,
        nameRu: row.district.nameRu,
        nameEn: row.district.nameEn,
        centerLat: row.district.centerLat,
        centerLng: row.district.centerLng,
      },
      authorName: row.authorName,
      authorId: row.report.authorId,
      assignedOrganization:
        row.orgId && row.orgName && row.orgSlug
          ? { id: row.orgId, name: row.orgName, slug: row.orgSlug }
          : null,
      images: imagesByReport.get(row.report.id) ?? [],
      deadlineAt: row.report.deadlineAt ? row.report.deadlineAt.toISOString() : null,
      resolvedAt: row.report.resolvedAt ? row.report.resolvedAt.toISOString() : null,
      createdAt: row.report.createdAt.toISOString(),
      updatedAt: row.report.updatedAt.toISOString(),
    }));

    return { items, total, page, limit };
  } catch (error) {
    console.error('List reports failed:', error);
    throw new Error('Murojaatlar ro‘yxatini olishda xatolik.', { cause: error });
  }
}

export async function getReportDetail(
  identifier: string,
  viewer?: AuthenticatedUser,
): Promise<ReportDetailDTO | null> {
  try {
    const isNumeric = /^\d+$/.test(identifier);
    const [row] = await db
      .select({
        report: reports,
        category: categories,
        region: regions,
        district: districts,
        authorName: users.fullName,
        orgId: organizations.id,
        orgName: organizations.name,
        orgSlug: organizations.slug,
      })
      .from(reports)
      .innerJoin(categories, eq(reports.categoryId, categories.id))
      .innerJoin(regions, eq(reports.regionId, regions.id))
      .innerJoin(districts, eq(reports.districtId, districts.id))
      .innerJoin(users, eq(reports.authorId, users.id))
      .leftJoin(organizations, eq(reports.assignedOrgId, organizations.id))
      .where(
        isNumeric
          ? eq(reports.id, Number(identifier))
          : eq(reports.trackingNumber, identifier.toUpperCase()),
      );

    if (!row) return null;

    const isPrivileged =
      viewer &&
      (viewer.roleSlug === 'moderator' ||
        viewer.roleSlug === 'super_admin' ||
        (viewer.roleSlug === 'org_operator' &&
          row.report.assignedOrgId !== null &&
          viewer.organizationIds.includes(row.report.assignedOrgId)));

    if (!row.report.isPublic && viewer?.id !== row.report.authorId && !isPrivileged) {
      return null;
    }

    const imgs = await db
      .select()
      .from(reportImages)
      .where(eq(reportImages.reportId, row.report.id))
      .orderBy(asc(reportImages.createdAt));

    const historyRows = await db
      .select({
        id: reportStatusHistory.id,
        fromStatus: reportStatusHistory.fromStatus,
        toStatus: reportStatusHistory.toStatus,
        reason: reportStatusHistory.reason,
        createdAt: reportStatusHistory.createdAt,
        changedByName: users.fullName,
        changedByRole: roles.slug,
      })
      .from(reportStatusHistory)
      .innerJoin(users, eq(reportStatusHistory.changedById, users.id))
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(eq(reportStatusHistory.reportId, row.report.id))
      .orderBy(asc(reportStatusHistory.createdAt));

    const commentRows = await db
      .select({
        id: reportComments.id,
        authorId: reportComments.authorId,
        body: reportComments.body,
        isInternal: reportComments.isInternal,
        isOfficial: reportComments.isOfficial,
        createdAt: reportComments.createdAt,
        authorName: users.fullName,
        authorRole: roles.slug,
      })
      .from(reportComments)
      .innerJoin(users, eq(reportComments.authorId, users.id))
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(eq(reportComments.reportId, row.report.id))
      .orderBy(asc(reportComments.createdAt));

    const visibleComments = isPrivileged
      ? commentRows
      : commentRows.filter((c) => !c.isInternal);

    const feedbackRows = await db
      .select({
        id: feedback.id,
        userId: feedback.userId,
        rating: feedback.rating,
        comment: feedback.comment,
        reopenRequested: feedback.reopenRequested,
        createdAt: feedback.createdAt,
        userName: users.fullName,
      })
      .from(feedback)
      .innerJoin(users, eq(feedback.userId, users.id))
      .where(eq(feedback.reportId, row.report.id))
      .orderBy(desc(feedback.createdAt));

    return {
      id: row.report.id,
      trackingNumber: row.report.trackingNumber,
      title: row.report.title,
      description: row.report.description,
      address: row.report.address,
      additionalInfo: row.report.additionalInfo,
      latitude: row.report.latitude,
      longitude: row.report.longitude,
      status: row.report.status as ReportStatus,
      priority: row.report.priority as ReportPriority,
      isPublic: row.report.isPublic,
      isDuplicateOfId: row.report.isDuplicateOfId,
      category: {
        id: row.category.id,
        slug: row.category.slug,
        nameUz: row.category.nameUz,
        nameRu: row.category.nameRu,
        nameEn: row.category.nameEn,
        icon: row.category.icon,
        colorHex: row.category.colorHex,
        slaHours: row.category.slaHours,
        isActive: row.category.isActive,
        sortOrder: row.category.sortOrder,
      },
      region: {
        id: row.region.id,
        code: row.region.code,
        nameUz: row.region.nameUz,
        nameRu: row.region.nameRu,
        nameEn: row.region.nameEn,
        centerLat: row.region.centerLat,
        centerLng: row.region.centerLng,
      },
      district: {
        id: row.district.id,
        regionId: row.district.regionId,
        nameUz: row.district.nameUz,
        nameRu: row.district.nameRu,
        nameEn: row.district.nameEn,
        centerLat: row.district.centerLat,
        centerLng: row.district.centerLng,
      },
      authorName: row.authorName,
      authorId: row.report.authorId,
      assignedOrganization:
        row.orgId && row.orgName && row.orgSlug
          ? { id: row.orgId, name: row.orgName, slug: row.orgSlug }
          : null,
      images: imgs.map((img) => ({
        id: img.id,
        imageType: img.imageType as 'initial' | 'resolution',
        fileName: img.fileName,
        mimeType: img.mimeType,
        fileSize: img.fileSize,
        url: img.url,
        createdAt: img.createdAt.toISOString(),
      })),
      deadlineAt: row.report.deadlineAt ? row.report.deadlineAt.toISOString() : null,
      resolvedAt: row.report.resolvedAt ? row.report.resolvedAt.toISOString() : null,
      createdAt: row.report.createdAt.toISOString(),
      updatedAt: row.report.updatedAt.toISOString(),
      history: historyRows.map((h) => ({
        id: h.id,
        fromStatus: h.fromStatus as ReportStatus | null,
        toStatus: h.toStatus as ReportStatus,
        reason: h.reason,
        changedByName: h.changedByName,
        changedByRole: h.changedByRole as RoleSlug,
        createdAt: h.createdAt.toISOString(),
      })),
      comments: visibleComments.map((c) => ({
        id: c.id,
        authorId: c.authorId,
        authorName: c.authorName,
        authorRole: c.authorRole as RoleSlug,
        body: c.body,
        isInternal: c.isInternal,
        isOfficial: c.isOfficial,
        createdAt: c.createdAt.toISOString(),
      })),
      feedbackList: feedbackRows.map((f) => ({
        id: f.id,
        userId: f.userId,
        userName: f.userName,
        rating: f.rating,
        comment: f.comment,
        reopenRequested: f.reopenRequested,
        createdAt: f.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    console.error('Get report detail failed:', error);
    throw new Error('Murojaat tafsilotlarini olishda xatolik.', { cause: error });
  }
}

export async function updateReportRecord(params: {
  reportId: number;
  actor: AuthenticatedUser;
  input: Partial<{
    title: string;
    categoryId: number;
    regionId: number;
    districtId: number;
    description: string;
    address: string;
    additionalInfo: string | null;
    latitude: number;
    longitude: number;
    priority: ReportPriority;
  }>;
  ipAddress?: string | null;
}) {
  const [existing] = await db.select().from(reports).where(eq(reports.id, params.reportId));
  if (!existing) return { status: 404 as const, error: 'Murojaat topilmadi.' };

  const permitted = canUserEditReport({
    role: params.actor.roleSlug,
    userId: params.actor.id,
    authorId: existing.authorId,
    status: existing.status as ReportStatus,
  });

  if (!permitted) {
    return {
      status: 403 as const,
      error: 'Ushbu bosqichda murojaatni tahrirlashga ruxsat yo‘q.',
    };
  }

  const [updated] = await db
    .update(reports)
    .set({
      ...params.input,
      updatedAt: new Date(),
    })
    .where(eq(reports.id, params.reportId))
    .returning();

  await recordAuditLog({
    actorId: params.actor.id,
    action: 'report.updated',
    entityType: 'report',
    entityId: params.reportId,
    metadata: params.input,
    ipAddress: params.ipAddress,
  });

  return { status: 200 as const, report: updated };
}

export async function withdrawReportRecord(params: {
  reportId: number;
  actor: AuthenticatedUser;
  ipAddress?: string | null;
}) {
  const [existing] = await db.select().from(reports).where(eq(reports.id, params.reportId));
  if (!existing) return { status: 404 as const, error: 'Murojaat topilmadi.' };

  const permitted = canUserWithdrawReport({
    role: params.actor.roleSlug,
    userId: params.actor.id,
    authorId: existing.authorId,
    status: existing.status as ReportStatus,
  });

  if (!permitted) {
    return {
      status: 403 as const,
      error: 'Ushbu holatdagi murojaatni qaytarib olish mumkin emas.',
    };
  }

  await db.delete(reports).where(eq(reports.id, params.reportId));
  await recordAuditLog({
    actorId: params.actor.id,
    action: 'report.withdrawn',
    entityType: 'report',
    entityId: params.reportId,
    metadata: { trackingNumber: existing.trackingNumber },
    ipAddress: params.ipAddress,
  });

  return { status: 200 as const };
}

export async function transitionReportStatusRecord(params: {
  reportId: number;
  actor: AuthenticatedUser;
  toStatus: ReportStatus;
  reason?: string;
  ipAddress?: string | null;
}) {
  const [existing] = await db.select().from(reports).where(eq(reports.id, params.reportId));
  if (!existing) return { status: 404 as const, error: 'Murojaat topilmadi.' };

  const isAssignedOrgMember =
    existing.assignedOrgId !== null &&
    params.actor.organizationIds.includes(existing.assignedOrgId);

  const check = canTransitionStatus({
    role: params.actor.roleSlug,
    fromStatus: existing.status as ReportStatus,
    toStatus: params.toStatus,
    isAuthor: existing.authorId === params.actor.id,
    isAssignedOrgMember,
  });

  if (!check.allowed) {
    return { status: 403 as const, error: check.reason || 'Holatni o‘zgartirishga ruxsat yo‘q.' };
  }

  const now = new Date();
  const [updated] = await db.transaction(async (tx) => {
    const [r] = await tx
      .update(reports)
      .set({
        status: params.toStatus,
        resolvedAt: params.toStatus === 'resolved' ? now : existing.resolvedAt,
        updatedAt: now,
      })
      .where(eq(reports.id, params.reportId))
      .returning();

    await tx.insert(reportStatusHistory).values({
      reportId: params.reportId,
      changedById: params.actor.id,
      fromStatus: existing.status,
      toStatus: params.toStatus,
      reason: params.reason ?? null,
    });

    return [r];
  });

  await createNotification({
    userId: existing.authorId,
    reportId: existing.id,
    type: 'status_changed',
    title: `Murojaat holati yangilandi: ${existing.trackingNumber}`,
    message: `Holat "${existing.status}" dan "${params.toStatus}" ga o‘zgardi.${params.reason ? ` Izoh: ${params.reason}` : ''}`,
  });

  await recordAuditLog({
    actorId: params.actor.id,
    action: 'report.status_changed',
    entityType: 'report',
    entityId: existing.id,
    metadata: { from: existing.status, to: params.toStatus, reason: params.reason },
    ipAddress: params.ipAddress,
  });

  return { status: 200 as const, report: updated };
}

export async function assignReportRecord(params: {
  reportId: number;
  actor: AuthenticatedUser;
  organizationId: number;
  deadlineAt?: Date | null;
  notes?: string;
  ipAddress?: string | null;
}) {
  const [existing] = await db.select().from(reports).where(eq(reports.id, params.reportId));
  if (!existing) return { status: 404 as const, error: 'Murojaat topilmadi.' };

  const [org] = await db
    .select()
    .from(organizations)
    .where(eq(organizations.id, params.organizationId));
  if (!org) return { status: 404 as const, error: 'Tashkilot topilmadi.' };

  if (existing.status === 'rejected') {
    return { status: 400 as const, error: 'Rad etilgan murojaatni tashkilotga biriktirib bo‘lmaydi.' };
  }

  const now = new Date();
  const [updated] = await db.transaction(async (tx) => {
    await tx
      .update(reportAssignments)
      .set({ isActive: false, updatedAt: now })
      .where(eq(reportAssignments.reportId, params.reportId));

    await tx.insert(reportAssignments).values({
      reportId: params.reportId,
      organizationId: params.organizationId,
      assignedById: params.actor.id,
      deadlineAt: params.deadlineAt ?? null,
      notes: params.notes ?? null,
      isActive: true,
    });

    const [r] = await tx
      .update(reports)
      .set({
        assignedOrgId: params.organizationId,
        deadlineAt: params.deadlineAt ?? existing.deadlineAt,
        status: 'assigned',
        updatedAt: now,
      })
      .where(eq(reports.id, params.reportId))
      .returning();

    await tx.insert(reportStatusHistory).values({
      reportId: params.reportId,
      changedById: params.actor.id,
      fromStatus: existing.status,
      toStatus: 'assigned',
      reason: `Mas’ul tashkilot biriktirildi: ${org.name}${params.notes ? ` — ${params.notes}` : ''}`,
    });

    return [r];
  });

  await createNotification({
    userId: existing.authorId,
    reportId: existing.id,
    type: 'assigned',
    title: `Tashkilot biriktirildi: ${existing.trackingNumber}`,
    message: `Murojaatingiz "${org.name}" tashkilotiga ijro uchun yuborildi.`,
  });

  await notifyOrganizationOperators({
    organizationId: org.id,
    reportId: existing.id,
    title: `Yangi topshiriq: ${existing.trackingNumber}`,
    message: `"${existing.title}" murojaati tashkilotingizga biriktirildi.`,
  });

  await recordAuditLog({
    actorId: params.actor.id,
    action: 'report.assigned',
    entityType: 'report',
    entityId: existing.id,
    metadata: { organizationId: org.id, organizationName: org.name },
    ipAddress: params.ipAddress,
  });

  return { status: 200 as const, report: updated };
}
