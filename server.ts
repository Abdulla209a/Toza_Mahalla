import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  categories,
  districts,
  feedback,
  organizations,
  organizationUsers,
  platformSettings,
  regions,
  reportComments,
  reportImages,
  reports,
  reportStatusHistory,
  roles,
  users,
} from './src/db/schema.ts';
import { ensureSeedReferenceData } from './src/db/seed.ts';
import {
  detectValidImageMime,
  generateRandomToken,
  hashPassword,
  mimeToExtension,
  resolveSafeUploadPath,
  sha256Hex,
  signSessionToken,
  verifyPassword,
} from './src/lib/security.ts';
import {
  adminUpdateUserSchema,
  assignReportSchema,
  bulkReportActionSchema,
  categoryMutationSchema,
  createCommentSchema,
  createFeedbackSchema,
  createOrganizationSchema,
  createReportSchema,
  loginSchema,
  registerSchema,
  requestPasswordResetSchema,
  resetPasswordSchema,
  statusTransitionSchema,
  updateProfileSchema,
  updateReportSchema,
} from './src/lib/validation.ts';
import { optionalAuth, requireAuth, requireRole, type AuthRequest } from './src/middleware/auth.ts';
import { getAnalyticsOverview } from './src/services/analytics.ts';
import { listAuditLogs, recordAuditLog } from './src/services/audit.ts';
import {
  createNotification,
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notifyModerators,
} from './src/services/notifications.ts';
import {
  assignReportRecord,
  createReportRecord,
  findPotentialDuplicates,
  getReportDetail,
  listReports,
  transitionReportStatusRecord,
  updateReportRecord,
  withdrawReportRecord,
} from './src/services/reports.ts';
import type { ReportStatus } from './src/shared/types.ts';

const PORT = Number(process.env['PORT'] || 3000);
const UPLOAD_ROOT = path.resolve(process.cwd(), 'uploads');
const REPORT_UPLOAD_DIR = path.resolve(UPLOAD_ROOT, 'reports');
fs.mkdirSync(REPORT_UPLOAD_DIR, { recursive: true });

const app = express();
app.set('trust proxy', 1);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '2mb' }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Juda ko‘p urinish. Iltimos, birozdan keyin qayta urinib ko‘ring.' },
});

const writeLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'So‘rovlar limiti oshdi. Biroz kuting.' },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max per image
    files: 5,
  },
});

// Serve validated uploaded images safely
app.use(
  '/uploads',
  express.static(UPLOAD_ROOT, {
    fallthrough: false,
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400');
    },
  }),
);

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'tozamahalla' });
});

// Reference Metadata (Categories, Regions, Districts, Organizations, Roles)
app.get('/api/meta', async (_req: Request, res: Response) => {
  try {
    await ensureSeedReferenceData();
    const [catRows, regRows, distRows, orgRows, roleRows] = await Promise.all([
      db.select().from(categories).orderBy(categories.sortOrder, categories.id),
      db.select().from(regions).orderBy(regions.id),
      db.select().from(districts).orderBy(districts.id),
      db
        .select({
          id: organizations.id,
          name: organizations.name,
          slug: organizations.slug,
          description: organizations.description,
          email: organizations.email,
          phone: organizations.phone,
          regionId: organizations.regionId,
          districtId: organizations.districtId,
          serviceCategorySlugs: organizations.serviceCategorySlugs,
          isActive: organizations.isActive,
          createdAt: organizations.createdAt,
        })
        .from(organizations)
        .orderBy(organizations.name),
      db.select().from(roles).orderBy(roles.id),
    ]);

    res.json({
      categories: catRows,
      regions: regRows,
      districts: distRows,
      organizations: orgRows,
      roles: roleRows,
    });
  } catch (error) {
    console.error('Failed to load metadata:', error);
    res.status(500).json({ error: 'Ma’lumotnomalarni yuklashda xatolik.' });
  }
});

// Public Analytics Overview (from real DB)
app.get('/api/analytics/overview', async (_req: Request, res: Response) => {
  try {
    await ensureSeedReferenceData();
    const overview = await getAnalyticsOverview();
    res.json(overview);
  } catch (error) {
    console.error('Failed to load analytics:', error);
    res.status(500).json({ error: 'Statistikani yuklashda xatolik.' });
  }
});

// ================= AUTHENTICATION ROUTES =================

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res: Response) => {
  res.json({ user: req.authUser });
});

app.post('/api/auth/register', authLimiter, async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Ma’lumotlar noto‘g‘ri.' });
    return;
  }

  try {
    await ensureSeedReferenceData();
    const emailLower = parsed.data.email.toLowerCase();
    const [existing] = await db.select().from(users).where(eq(users.email, emailLower));
    if (existing) {
      res.status(409).json({ error: 'Ushbu email manzili bilan hisob allaqachon mavjud.' });
      return;
    }

    const [citizenRole] = await db.select().from(roles).where(eq(roles.slug, 'citizen'));
    if (!citizenRole) {
      res.status(500).json({ error: 'Tizim rollari topilmadi.' });
      return;
    }

    const rawVerifyToken = generateRandomToken(24);
    const uid = `local_${crypto.randomUUID()}`;
    const [createdUser] = await db
      .insert(users)
      .values({
        uid,
        email: emailLower,
        fullName: parsed.data.fullName,
        phone: parsed.data.phone || null,
        roleId: citizenRole.id,
        passwordHash: hashPassword(parsed.data.password),
        isEmailVerified: false,
        emailVerificationTokenHash: sha256Hex(rawVerifyToken),
        emailVerificationExpiresAt: new Date(Date.now() + 24 * 3600 * 1000),
      })
      .returning();

    await createNotification({
      userId: createdUser.id,
      type: 'welcome',
      title: 'TozaMahalla platformasiga xush kelibsiz',
      message: 'Hisobingiz muvaffaqiyatli yaratildi. Endi mahalla muammolari haqida xabar yuborishingiz mumkin.',
    });

    await recordAuditLog({
      actorId: createdUser.id,
      action: 'user.registered',
      entityType: 'user',
      entityId: createdUser.id,
      ipAddress: req.ip,
    });

    const token = signSessionToken(createdUser.uid, createdUser.email);
    res.status(201).json({
      token,
      user: {
        id: createdUser.id,
        uid: createdUser.uid,
        email: createdUser.email,
        fullName: createdUser.fullName,
        phone: createdUser.phone,
        avatarUrl: createdUser.avatarUrl,
        roleSlug: 'citizen',
        roleNameUz: citizenRole.nameUz,
        isEmailVerified: createdUser.isEmailVerified,
        preferredLocale: createdUser.preferredLocale,
        isActive: createdUser.isActive,
        organizations: [],
        createdAt: createdUser.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Ro‘yxatdan o‘tishda xatolik yuz berdi.' });
  }
});

app.post('/api/auth/login', authLimiter, async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Ma’lumotlar noto‘g‘ri.' });
    return;
  }

  try {
    await ensureSeedReferenceData();
    const emailLower = parsed.data.email.toLowerCase();
    const [userRow] = await db.select().from(users).where(eq(users.email, emailLower));

    if (!userRow || !userRow.passwordHash || !verifyPassword(parsed.data.password, userRow.passwordHash)) {
      res.status(401).json({ error: 'Email yoki parol noto‘g‘ri.' });
      return;
    }

    if (!userRow.isActive) {
      res.status(403).json({ error: 'Hisobingiz faol emas. Administratorga murojaat qiling.' });
      return;
    }

    const [roleRow] = await db.select().from(roles).where(eq(roles.id, userRow.roleId));
    const orgRows = await db
      .select({
        id: organizations.id,
        name: organizations.name,
        slug: organizations.slug,
        title: organizationUsers.title,
        isLead: organizationUsers.isLead,
      })
      .from(organizationUsers)
      .innerJoin(organizations, eq(organizationUsers.organizationId, organizations.id))
      .where(eq(organizationUsers.userId, userRow.id));

    const token = signSessionToken(userRow.uid, userRow.email);
    res.json({
      token,
      user: {
        id: userRow.id,
        uid: userRow.uid,
        email: userRow.email,
        fullName: userRow.fullName,
        phone: userRow.phone,
        avatarUrl: userRow.avatarUrl,
        roleSlug: roleRow?.slug || 'citizen',
        roleNameUz: roleRow?.nameUz || 'Fuqaro',
        isEmailVerified: userRow.isEmailVerified,
        preferredLocale: userRow.preferredLocale,
        isActive: userRow.isActive,
        organizations: orgRows,
        createdAt: userRow.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Kirishda xatolik yuz berdi.' });
  }
});

app.post('/api/auth/verify-email', authLimiter, async (req: Request, res: Response) => {
  const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  if (!token) {
    res.status(400).json({ error: 'Tasdiqlash kodi kiritilmadi.' });
    return;
  }

  try {
    const tokenHash = sha256Hex(token);
    const [userRow] = await db
      .select()
      .from(users)
      .where(eq(users.emailVerificationTokenHash, tokenHash));

    if (
      !userRow ||
      !userRow.emailVerificationExpiresAt ||
      userRow.emailVerificationExpiresAt < new Date()
    ) {
      res.status(400).json({ error: 'Tasdiqlash havolasi yaroqsiz yoki muddati tugagan.' });
      return;
    }

    await db
      .update(users)
      .set({
        isEmailVerified: true,
        emailVerificationTokenHash: null,
        emailVerificationExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userRow.id));

    res.json({ verified: true });
  } catch (error) {
    console.error('Email verification error:', error);
    res.status(500).json({ error: 'Email tasdiqlashda xatolik.' });
  }
});

app.post('/api/auth/request-password-reset', authLimiter, async (req: Request, res: Response) => {
  const parsed = requestPasswordResetSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Email manzili noto‘g‘ri.' });
    return;
  }

  try {
    const [userRow] = await db
      .select()
      .from(users)
      .where(eq(users.email, parsed.data.email.toLowerCase()));

    if (userRow) {
      const rawToken = generateRandomToken(24);
      await db
        .update(users)
        .set({
          passwordResetTokenHash: sha256Hex(rawToken),
          passwordResetExpiresAt: new Date(Date.now() + 3600 * 1000),
          updatedAt: new Date(),
        })
        .where(eq(users.id, userRow.id));
    }

    res.json({
      message: 'Agar ushbu email tizimda ro‘yxatdan o‘tgan bo‘lsa, tiklash ko‘rsatmasi yuborildi.',
    });
  } catch (error) {
    console.error('Password reset request error:', error);
    res.status(500).json({ error: 'So‘rovni bajarishda xatolik.' });
  }
});

app.post('/api/auth/reset-password', authLimiter, async (req: Request, res: Response) => {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Ma’lumotlar noto‘g‘ri.' });
    return;
  }

  try {
    const tokenHash = sha256Hex(parsed.data.token);
    const [userRow] = await db
      .select()
      .from(users)
      .where(eq(users.passwordResetTokenHash, tokenHash));

    if (
      !userRow ||
      !userRow.passwordResetExpiresAt ||
      userRow.passwordResetExpiresAt < new Date()
    ) {
      res.status(400).json({ error: 'Tiklash kodi yaroqsiz yoki muddati tugagan.' });
      return;
    }

    await db
      .update(users)
      .set({
        passwordHash: hashPassword(parsed.data.newPassword),
        passwordResetTokenHash: null,
        passwordResetExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userRow.id));

    await recordAuditLog({
      actorId: userRow.id,
      action: 'user.password_reset',
      entityType: 'user',
      entityId: userRow.id,
      ipAddress: req.ip,
    });

    res.json({ success: true });
  } catch (error) {
    console.error('Password reset error:', error);
    res.status(500).json({ error: 'Parolni tiklashda xatolik.' });
  }
});

app.patch('/api/auth/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Ma’lumotlar noto‘g‘ri.' });
    return;
  }

  try {
    const [updated] = await db
      .update(users)
      .set({
        fullName: parsed.data.fullName,
        phone: parsed.data.phone || null,
        preferredLocale: parsed.data.preferredLocale || req.authUser!.preferredLocale,
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.authUser!.id))
      .returning();

    res.json({
      user: {
        ...req.authUser!,
        fullName: updated.fullName,
        phone: updated.phone,
        preferredLocale: updated.preferredLocale,
      },
    });
  } catch (error) {
    console.error('Profile update error:', error);
    res.status(500).json({ error: 'Profilni yangilashda xatolik.' });
  }
});

// ================= REPORTS ROUTES =================

app.get('/api/reports', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeedReferenceData();
    const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
    const categoryId = req.query['categoryId'] ? Number(req.query['categoryId']) : undefined;
    const regionId = req.query['regionId'] ? Number(req.query['regionId']) : undefined;
    const districtId = req.query['districtId'] ? Number(req.query['districtId']) : undefined;
    const status = typeof req.query['status'] === 'string' ? (req.query['status'] as ReportStatus) : undefined;
    const sort =
      req.query['sort'] === 'oldest' || req.query['sort'] === 'priority'
        ? req.query['sort']
        : 'newest';
    const page = req.query['page'] ? Number(req.query['page']) : 1;
    const limit = req.query['limit'] ? Number(req.query['limit']) : 20;
    const mineOnly = req.query['mineOnly'] === 'true';
    const orgScopeOnly = req.query['orgScopeOnly'] === 'true';
    const includeAllVisibility = req.query['includeAll'] === 'true';

    const result = await listReports(
      {
        search,
        categoryId: Number.isFinite(categoryId) ? categoryId : undefined,
        regionId: Number.isFinite(regionId) ? regionId : undefined,
        districtId: Number.isFinite(districtId) ? districtId : undefined,
        status,
        sort,
        page: Number.isFinite(page) ? page : 1,
        limit: Number.isFinite(limit) ? limit : 20,
        mineOnly,
        orgScopeOnly,
        includeAllVisibility,
      },
      req.authUser,
    );

    res.json(result);
  } catch (error) {
    console.error('GET /api/reports failed:', error);
    res.status(500).json({ error: 'Murojaatlarni yuklashda xatolik.' });
  }
});

app.get('/api/reports/duplicates', requireAuth, async (req: AuthRequest, res: Response) => {
  const categoryId = Number(req.query['categoryId']);
  const latitude = Number(req.query['latitude']);
  const longitude = Number(req.query['longitude']);

  if (!Number.isFinite(categoryId) || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    res.status(400).json({ error: 'Kategoriya va koordinatalar talab qilinadi.' });
    return;
  }

  try {
    const duplicates = await findPotentialDuplicates({ categoryId, latitude, longitude });
    res.json({ duplicates });
  } catch (error) {
    console.error('Duplicate check failed:', error);
    res.status(500).json({ error: 'Takroriy murojaatlarni tekshirishda xatolik.' });
  }
});

app.get('/api/reports/:identifier', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeedReferenceData();
    const detail = await getReportDetail(String(req.params['identifier']), req.authUser);
    if (!detail) {
      res.status(404).json({ error: 'Murojaat topilmadi.' });
      return;
    }
    res.json({ report: detail });
  } catch (error) {
    console.error('GET /api/reports/:identifier failed:', error);
    res.status(500).json({ error: 'Murojaat ma’lumotlarini yuklashda xatolik.' });
  }
});

app.post('/api/reports', requireAuth, writeLimiter, async (req: AuthRequest, res: Response) => {
  const parsed = createReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Shakl ma’lumotlari noto‘g‘ri.' });
    return;
  }

  try {
    const created = await createReportRecord({
      author: req.authUser!,
      input: parsed.data,
      ipAddress: req.ip,
    });
    res.status(201).json({ report: created });
  } catch (error) {
    console.error('POST /api/reports failed:', error);
    res.status(500).json({ error: 'Murojaatni yuborishda xatolik.' });
  }
});

app.patch('/api/reports/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const reportId = Number(req.params['id']);
  if (!Number.isInteger(reportId) || reportId <= 0) {
    res.status(400).json({ error: 'Noto‘g‘ri murojaat identifikatori.' });
    return;
  }

  const parsed = updateReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Ma’lumotlar noto‘g‘ri.' });
    return;
  }

  try {
    const result = await updateReportRecord({
      reportId,
      actor: req.authUser!,
      input: parsed.data,
      ipAddress: req.ip,
    });
    if (result.status !== 200) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ report: result.report });
  } catch (error) {
    console.error('PATCH /api/reports/:id failed:', error);
    res.status(500).json({ error: 'Murojaatni tahrirlashda xatolik.' });
  }
});

app.delete('/api/reports/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const reportId = Number(req.params['id']);
  if (!Number.isInteger(reportId) || reportId <= 0) {
    res.status(400).json({ error: 'Noto‘g‘ri murojaat identifikatori.' });
    return;
  }

  try {
    const result = await withdrawReportRecord({
      reportId,
      actor: req.authUser!,
      ipAddress: req.ip,
    });
    if (result.status !== 200) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/reports/:id failed:', error);
    res.status(500).json({ error: 'Murojaatni qaytarib olishda xatolik.' });
  }
});

// Secure photo upload with magic-byte verification and strict authorization
app.post(
  '/api/reports/:id/images',
  requireAuth,
  writeLimiter,
  upload.array('images', 5),
  async (req: AuthRequest, res: Response) => {
    const reportId = Number(req.params['id']);
    if (!Number.isInteger(reportId) || reportId <= 0) {
      res.status(400).json({ error: 'Noto‘g‘ri murojaat identifikatori.' });
      return;
    }

    const imageType = req.body?.imageType === 'resolution' ? 'resolution' : 'initial';
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (files.length === 0) {
      res.status(400).json({ error: 'Kamida bitta rasm fayli yuklang.' });
      return;
    }

    try {
      const [reportRow] = await db.select().from(reports).where(eq(reports.id, reportId));
      if (!reportRow) {
        res.status(404).json({ error: 'Murojaat topilmadi.' });
        return;
      }

      const actor = req.authUser!;
      const isAuthor = reportRow.authorId === actor.id;
      const isModerator = actor.roleSlug === 'moderator' || actor.roleSlug === 'super_admin';
      const isAssignedOrg =
        actor.roleSlug === 'org_operator' &&
        reportRow.assignedOrgId !== null &&
        actor.organizationIds.includes(reportRow.assignedOrgId);

      if (imageType === 'resolution' && !isModerator && !isAssignedOrg) {
        res.status(403).json({
          error: 'Hal etilganlik fotosini faqat mas’ul tashkilot yoki moderator yuklashi mumkin.',
        });
        return;
      }
      if (imageType === 'initial' && !isAuthor && !isModerator) {
        res.status(403).json({ error: 'Ushbu murojaatga rasm biriktirishga ruxsat yo‘q.' });
        return;
      }

      const savedRows = [];
      for (const file of files) {
        const detectedMime = detectValidImageMime(file.buffer);
        if (!detectedMime) {
          res.status(400).json({
            error: 'Faqat haqiqiy JPEG, PNG yoki WebP rasmlarni yuklash mumkin.',
          });
          return;
        }
        const ext = mimeToExtension(detectedMime);
        const safeName = `${reportId}_${Date.now()}_${crypto.randomUUID()}.${ext}`;
        const destPath = resolveSafeUploadPath(REPORT_UPLOAD_DIR, safeName);
        await fs.promises.writeFile(destPath, file.buffer);

        const [insertedImg] = await db
          .insert(reportImages)
          .values({
            reportId,
            uploadedById: actor.id,
            imageType,
            fileName: safeName,
            mimeType: detectedMime,
            fileSize: file.size,
            url: `/uploads/reports/${safeName}`,
          })
          .returning();
        savedRows.push(insertedImg);
      }

      await recordAuditLog({
        actorId: actor.id,
        action: 'report.images_uploaded',
        entityType: 'report',
        entityId: reportId,
        metadata: { count: savedRows.length, imageType },
        ipAddress: req.ip,
      });

      res.status(201).json({ images: savedRows });
    } catch (error) {
      console.error('Image upload failed:', error);
      res.status(500).json({ error: 'Rasmni saqlashda xatolik yuz berdi.' });
    }
  },
);

app.post('/api/reports/:id/status', requireAuth, async (req: AuthRequest, res: Response) => {
  const reportId = Number(req.params['id']);
  if (!Number.isInteger(reportId) || reportId <= 0) {
    res.status(400).json({ error: 'Noto‘g‘ri murojaat identifikatori.' });
    return;
  }

  const parsed = statusTransitionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Holat ma’lumoti noto‘g‘ri.' });
    return;
  }

  try {
    const result = await transitionReportStatusRecord({
      reportId,
      actor: req.authUser!,
      toStatus: parsed.data.toStatus,
      reason: parsed.data.reason,
      ipAddress: req.ip,
    });
    if (result.status !== 200) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ report: result.report });
  } catch (error) {
    console.error('Status transition failed:', error);
    res.status(500).json({ error: 'Holatni o‘zgartirishda xatolik.' });
  }
});

app.post(
  '/api/reports/:id/assign',
  requireAuth,
  requireRole('moderator', 'super_admin'),
  async (req: AuthRequest, res: Response) => {
    const reportId = Number(req.params['id']);
    if (!Number.isInteger(reportId) || reportId <= 0) {
      res.status(400).json({ error: 'Noto‘g‘ri murojaat identifikatori.' });
      return;
    }

    const parsed = assignReportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Biriktirish ma’lumotlari noto‘g‘ri.' });
      return;
    }

    try {
      const result = await assignReportRecord({
        reportId,
        actor: req.authUser!,
        organizationId: parsed.data.organizationId,
        deadlineAt: parsed.data.deadlineAt ? new Date(parsed.data.deadlineAt) : null,
        notes: parsed.data.notes,
        ipAddress: req.ip,
      });
      if (result.status !== 200) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ report: result.report });
    } catch (error) {
      console.error('Assign report failed:', error);
      res.status(500).json({ error: 'Tashkilotga biriktirishda xatolik.' });
    }
  },
);

app.post('/api/reports/:id/comments', requireAuth, async (req: AuthRequest, res: Response) => {
  const reportId = Number(req.params['id']);
  if (!Number.isInteger(reportId) || reportId <= 0) {
    res.status(400).json({ error: 'Noto‘g‘ri murojaat identifikatori.' });
    return;
  }

  const parsed = createCommentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Izoh matni kamida 2 ta belgidan iborat bo‘lsin.' });
    return;
  }

  try {
    const [reportRow] = await db.select().from(reports).where(eq(reports.id, reportId));
    if (!reportRow) {
      res.status(404).json({ error: 'Murojaat topilmadi.' });
      return;
    }

    const actor = req.authUser!;
    const isPrivileged =
      actor.roleSlug === 'moderator' ||
      actor.roleSlug === 'super_admin' ||
      (actor.roleSlug === 'org_operator' &&
        reportRow.assignedOrgId !== null &&
        actor.organizationIds.includes(reportRow.assignedOrgId));

    const isInternal = isPrivileged ? parsed.data.isInternal : false;
    const isOfficial = isPrivileged ? parsed.data.isOfficial : false;

    const [created] = await db
      .insert(reportComments)
      .values({
        reportId,
        authorId: actor.id,
        body: parsed.data.body,
        isInternal,
        isOfficial,
      })
      .returning();

    if (!isInternal && actor.id !== reportRow.authorId) {
      await createNotification({
        userId: reportRow.authorId,
        reportId,
        type: 'comment',
        title: `Yangi izoh: ${reportRow.trackingNumber}`,
        message: `${actor.fullName}: ${parsed.data.body.slice(0, 120)}`,
      });
    }

    res.status(201).json({ comment: created });
  } catch (error) {
    console.error('Create comment failed:', error);
    res.status(500).json({ error: 'Izoh qo‘shishda xatolik.' });
  }
});

app.post('/api/reports/:id/feedback', requireAuth, async (req: AuthRequest, res: Response) => {
  const reportId = Number(req.params['id']);
  if (!Number.isInteger(reportId) || reportId <= 0) {
    res.status(400).json({ error: 'Noto‘g‘ri murojaat identifikatori.' });
    return;
  }

  const parsed = createFeedbackSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Baholash ma’lumotlari noto‘g‘ri.' });
    return;
  }

  try {
    const [reportRow] = await db.select().from(reports).where(eq(reports.id, reportId));
    if (!reportRow) {
      res.status(404).json({ error: 'Murojaat topilmadi.' });
      return;
    }

    if (reportRow.authorId !== req.authUser!.id) {
      res.status(403).json({ error: 'Faqat murojaat muallifi baho qoldirishi mumkin.' });
      return;
    }

    if (reportRow.status !== 'resolved') {
      res.status(400).json({ error: 'Faqat hal qilingan murojaatlarni baholash mumkin.' });
      return;
    }

    const [created] = await db
      .insert(feedback)
      .values({
        reportId,
        userId: req.authUser!.id,
        rating: parsed.data.rating,
        comment: parsed.data.comment || null,
        reopenRequested: parsed.data.reopenRequested,
      })
      .returning();

    if (parsed.data.reopenRequested) {
      await db.transaction(async (tx) => {
        await tx
          .update(reports)
          .set({ status: 'reopened', updatedAt: new Date() })
          .where(eq(reports.id, reportId));
        await tx.insert(reportStatusHistory).values({
          reportId,
          changedById: req.authUser!.id,
          fromStatus: 'resolved',
          toStatus: 'reopened',
          reason: parsed.data.comment || 'Fuqaro qayta ko‘rib chiqishni so‘radi',
        });
      });

      await notifyModerators({
        reportId,
        title: `Qayta ochish so‘rovi: ${reportRow.trackingNumber}`,
        message: 'Fuqaro hal etilgan murojaatni qayta ochishni so‘radi.',
      });
    }

    res.status(201).json({ feedback: created });
  } catch (error) {
    console.error('Submit feedback failed:', error);
    res.status(500).json({ error: 'Fikr-mulohaza saqlashda xatolik.' });
  }
});

// ================= NOTIFICATIONS ROUTES =================

app.get('/api/notifications', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await listUserNotifications(req.authUser!.id);
    res.json({ notifications: rows });
  } catch (error) {
    console.error('GET /api/notifications failed:', error);
    res.status(500).json({ error: 'Bildirishnomalarni yuklashda xatolik.' });
  }
});

app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Noto‘g‘ri bildirishnoma ID.' });
    return;
  }
  try {
    await markNotificationRead(req.authUser!.id, id);
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Bildirishnomani yangilashda xatolik.' });
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await markAllNotificationsRead(req.authUser!.id);
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Bildirishnomalarni yangilashda xatolik.' });
  }
});

// ================= ADMIN & MODERATION ROUTES =================

app.get(
  '/api/admin/users',
  requireAuth,
  requireRole('super_admin', 'moderator'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const userRows = await db
        .select({
          id: users.id,
          uid: users.uid,
          email: users.email,
          fullName: users.fullName,
          phone: users.phone,
          isEmailVerified: users.isEmailVerified,
          isActive: users.isActive,
          createdAt: users.createdAt,
          roleSlug: roles.slug,
          roleNameUz: roles.nameUz,
        })
        .from(users)
        .innerJoin(roles, eq(users.roleId, roles.id))
        .orderBy(desc(users.createdAt));

      const orgLinks = await db
        .select({
          userId: organizationUsers.userId,
          organizationId: organizations.id,
          organizationName: organizations.name,
          title: organizationUsers.title,
        })
        .from(organizationUsers)
        .innerJoin(organizations, eq(organizationUsers.organizationId, organizations.id));

      const orgMap = new Map<number, typeof orgLinks>();
      for (const link of orgLinks) {
        const list = orgMap.get(link.userId) ?? [];
        list.push(link);
        orgMap.set(link.userId, list);
      }

      res.json({
        users: userRows.map((u) => ({
          ...u,
          organizations: orgMap.get(u.id) ?? [],
        })),
      });
    } catch (error) {
      console.error('Admin users fetch failed:', error);
      res.status(500).json({ error: 'Foydalanuvchilar ro‘yxatini yuklashda xatolik.' });
    }
  },
);

app.patch(
  '/api/admin/users/:id',
  requireAuth,
  requireRole('super_admin'),
  async (req: AuthRequest, res: Response) => {
    const userId = Number(req.params['id']);
    if (!Number.isInteger(userId) || userId <= 0) {
      res.status(400).json({ error: 'Noto‘g‘ri foydalanuvchi ID.' });
      return;
    }

    const parsed = adminUpdateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Ma’lumotlar noto‘g‘ri.' });
      return;
    }

    try {
      const [targetUser] = await db.select().from(users).where(eq(users.id, userId));
      if (!targetUser) {
        res.status(404).json({ error: 'Foydalanuvchi topilmadi.' });
        return;
      }

      const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
      if (parsed.data.roleSlug) {
        const [roleRow] = await db
          .select()
          .from(roles)
          .where(eq(roles.slug, parsed.data.roleSlug));
        if (roleRow) {
          updates.roleId = roleRow.id;
        }
      }
      if (typeof parsed.data.isActive === 'boolean') {
        updates.isActive = parsed.data.isActive;
      }

      await db.update(users).set(updates).where(eq(users.id, userId));

      if (parsed.data.organizationId !== undefined) {
        await db.delete(organizationUsers).where(eq(organizationUsers.userId, userId));
        if (parsed.data.organizationId !== null) {
          await db.insert(organizationUsers).values({
            organizationId: parsed.data.organizationId,
            userId,
            title: parsed.data.orgTitle || 'Operator',
            isLead: false,
          });
        }
      }

      await recordAuditLog({
        actorId: req.authUser!.id,
        action: 'admin.user_updated',
        entityType: 'user',
        entityId: userId,
        metadata: parsed.data,
        ipAddress: req.ip,
      });

      res.json({ success: true });
    } catch (error) {
      console.error('Admin update user failed:', error);
      res.status(500).json({ error: 'Foydalanuvchini yangilashda xatolik.' });
    }
  },
);

app.post(
  '/api/admin/organizations',
  requireAuth,
  requireRole('super_admin'),
  async (req: AuthRequest, res: Response) => {
    const parsed = createOrganizationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Tashkilot ma’lumotlari noto‘g‘ri.' });
      return;
    }

    try {
      const baseSlug = parsed.data.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const slug = `${baseSlug || 'org'}-${Date.now().toString(36)}`;

      const [created] = await db
        .insert(organizations)
        .values({
          name: parsed.data.name,
          slug,
          description: parsed.data.description,
          email: parsed.data.email,
          phone: parsed.data.phone,
          regionId: parsed.data.regionId,
          districtId: parsed.data.districtId ?? null,
          serviceCategorySlugs: parsed.data.serviceCategorySlugs,
        })
        .returning();

      await recordAuditLog({
        actorId: req.authUser!.id,
        action: 'admin.organization_created',
        entityType: 'organization',
        entityId: created.id,
        metadata: { name: created.name },
        ipAddress: req.ip,
      });

      res.status(201).json({ organization: created });
    } catch (error) {
      console.error('Create organization failed:', error);
      res.status(500).json({ error: 'Tashkilot yaratishda xatolik.' });
    }
  },
);

app.post(
  '/api/admin/categories',
  requireAuth,
  requireRole('super_admin'),
  async (req: AuthRequest, res: Response) => {
    const parsed = categoryMutationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Kategoriya ma’lumotlari noto‘g‘ri.' });
      return;
    }

    try {
      const [created] = await db.insert(categories).values(parsed.data).returning();
      await recordAuditLog({
        actorId: req.authUser!.id,
        action: 'admin.category_created',
        entityType: 'category',
        entityId: created.id,
        metadata: { slug: created.slug },
        ipAddress: req.ip,
      });
      res.status(201).json({ category: created });
    } catch (error) {
      console.error('Create category failed:', error);
      res.status(500).json({ error: 'Kategoriya yaratishda xatolik.' });
    }
  },
);

app.patch(
  '/api/admin/categories/:id',
  requireAuth,
  requireRole('super_admin'),
  async (req: AuthRequest, res: Response) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Noto‘g‘ri kategoriya ID.' });
      return;
    }
    const parsed = categoryMutationSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Ma’lumotlar noto‘g‘ri.' });
      return;
    }

    try {
      const [updated] = await db
        .update(categories)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(categories.id, id))
        .returning();
      res.json({ category: updated });
    } catch (error) {
      console.error('Update category failed:', error);
      res.status(500).json({ error: 'Kategoriyani yangilashda xatolik.' });
    }
  },
);

app.post(
  '/api/admin/reports/bulk',
  requireAuth,
  requireRole('moderator', 'super_admin'),
  async (req: AuthRequest, res: Response) => {
    const parsed = bulkReportActionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Ommaviy amal ma’lumotlari noto‘g‘ri.' });
      return;
    }

    try {
      const results: Array<{ id: number; ok: boolean; error?: string }> = [];
      for (const reportId of parsed.data.reportIds) {
        if (parsed.data.action === 'approve') {
          const r = await transitionReportStatusRecord({
            reportId,
            actor: req.authUser!,
            toStatus: 'approved',
            reason: parsed.data.reason || 'Ommaviy moderatsiya orqali tasdiqlandi',
            ipAddress: req.ip,
          });
          results.push({ id: reportId, ok: r.status === 200, error: r.status !== 200 ? r.error : undefined });
        } else if (parsed.data.action === 'reject') {
          const r = await transitionReportStatusRecord({
            reportId,
            actor: req.authUser!,
            toStatus: 'rejected',
            reason: parsed.data.reason || 'Ommaviy moderatsiya orqali rad etildi',
            ipAddress: req.ip,
          });
          results.push({ id: reportId, ok: r.status === 200, error: r.status !== 200 ? r.error : undefined });
        } else if (parsed.data.action === 'assign' && parsed.data.organizationId) {
          const r = await assignReportRecord({
            reportId,
            actor: req.authUser!,
            organizationId: parsed.data.organizationId,
            notes: parsed.data.reason,
            ipAddress: req.ip,
          });
          results.push({ id: reportId, ok: r.status === 200, error: r.status !== 200 ? r.error : undefined });
        }
      }

      res.json({ results });
    } catch (error) {
      console.error('Bulk action failed:', error);
      res.status(500).json({ error: 'Ommaviy amalni bajarishda xatolik.' });
    }
  },
);

app.get(
  '/api/admin/audit-logs',
  requireAuth,
  requireRole('super_admin', 'moderator'),
  async (req: AuthRequest, res: Response) => {
    const limit = req.query['limit'] ? Number(req.query['limit']) : 50;
    const offset = req.query['offset'] ? Number(req.query['offset']) : 0;
    try {
      const logs = await listAuditLogs(limit, offset);
      res.json({ logs });
    } catch {
      res.status(500).json({ error: 'Audit jurnalini yuklashda xatolik.' });
    }
  },
);

app.get(
  '/api/admin/settings',
  requireAuth,
  requireRole('super_admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db.select().from(platformSettings);
      res.json({ settings: rows });
    } catch {
      res.status(500).json({ error: 'Sozlamalarni yuklashda xatolik.' });
    }
  },
);

app.put(
  '/api/admin/settings',
  requireAuth,
  requireRole('super_admin'),
  async (req: AuthRequest, res: Response) => {
    const key = typeof req.body?.key === 'string' ? req.body.key.trim() : '';
    const value = req.body?.value;
    if (!key || typeof value !== 'object' || value === null) {
      res.status(400).json({ error: 'Sozlama kaliti va qiymati noto‘g‘ri.' });
      return;
    }

    try {
      const [updated] = await db
        .insert(platformSettings)
        .values({
          key,
          value,
          updatedById: req.authUser!.id,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: platformSettings.key,
          set: {
            value,
            updatedById: req.authUser!.id,
            updatedAt: new Date(),
          },
        })
        .returning();

      await recordAuditLog({
        actorId: req.authUser!.id,
        action: 'admin.setting_updated',
        entityType: 'platform_setting',
        entityId: key,
        metadata: { value },
        ipAddress: req.ip,
      });

      res.json({ setting: updated });
    } catch (error) {
      console.error('Update setting failed:', error);
      res.status(500).json({ error: 'Sozlamani saqlashda xatolik.' });
    }
  },
);

// ================= ORGANIZATION WORKSPACE ROUTES =================

app.get(
  '/api/org/dashboard',
  requireAuth,
  requireRole('org_operator', 'super_admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const actor = req.authUser!;
      const orgIds = actor.organizationIds;

      if (actor.roleSlug === 'org_operator' && orgIds.length === 0) {
        res.json({
          stats: {
            assignedTotal: 0,
            awaitingStart: 0,
            inProgress: 0,
            resolved: 0,
            overdue: 0,
            avgResolutionHours: null,
          },
          reports: [],
        });
        return;
      }

      const whereFilter =
        actor.roleSlug === 'super_admin' && orgIds.length === 0
          ? sql`${reports.assignedOrgId} is not null`
          : inArray(reports.assignedOrgId, orgIds);

      const [statsRow] = await db
        .select({
          assignedTotal: sql<number>`count(*)::int`,
          awaitingStart: sql<number>`count(*) filter (where ${reports.status} in ('assigned', 'reopened'))::int`,
          inProgress: sql<number>`count(*) filter (where ${reports.status} = 'in_progress')::int`,
          resolved: sql<number>`count(*) filter (where ${reports.status} = 'resolved')::int`,
          overdue: sql<number>`count(*) filter (where ${reports.deadlineAt} is not null and ${reports.deadlineAt} < now() and ${reports.status} != 'resolved')::int`,
          avgResolutionHours: sql<number | null>`avg(extract(epoch from (${reports.resolvedAt} - ${reports.createdAt})) / 3600.0) filter (where ${reports.status} = 'resolved' and ${reports.resolvedAt} is not null)`,
        })
        .from(reports)
        .where(whereFilter);

      const queue = await listReports(
        {
          orgScopeOnly: actor.roleSlug === 'org_operator',
          includeAllVisibility: true,
          limit: 50,
          sort: 'newest',
        },
        actor,
      );

      res.json({
        stats: {
          assignedTotal: statsRow?.assignedTotal ?? 0,
          awaitingStart: statsRow?.awaitingStart ?? 0,
          inProgress: statsRow?.inProgress ?? 0,
          resolved: statsRow?.resolved ?? 0,
          overdue: statsRow?.overdue ?? 0,
          avgResolutionHours:
            statsRow?.avgResolutionHours !== null && statsRow?.avgResolutionHours !== undefined
              ? Math.round(Number(statsRow.avgResolutionHours) * 10) / 10
              : null,
        },
        reports: queue.items.filter((r) => r.assignedOrganization !== null),
      });
    } catch (error) {
      console.error('Org dashboard error:', error);
      res.status(500).json({ error: 'Tashkilot ishchi maydonini yuklashda xatolik.' });
    }
  },
);

// ================= VITE / STATIC SPA MOUNT =================

async function startServer() {
  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TozaMahalla server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
