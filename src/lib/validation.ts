import { z } from 'zod';

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Ism kamida 2 ta belgidan iborat bo‘lishi kerak').max(120),
  email: z.string().trim().email('Email manzili noto‘g‘ri').max(180),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s\-()]{7,20}$/, 'Telefon raqami formati noto‘g‘ri')
    .optional()
    .or(z.literal('')),
  password: z
    .string()
    .min(8, 'Parol kamida 8 ta belgidan iborat bo‘lishi kerak')
    .max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Email manzili noto‘g‘ri'),
  password: z.string().min(1, 'Parolni kiriting').max(128),
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s\-()]{7,20}$/)
    .optional()
    .or(z.literal('')),
  preferredLocale: z.enum(['uz', 'ru', 'en']).optional(),
});

export const requestPasswordResetSchema = z.object({
  email: z.string().trim().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16).max(256),
  newPassword: z.string().min(8).max(128),
});

export const createReportSchema = z.object({
  title: z.string().trim().min(5, 'Sarlavha kamida 5 ta belgidan iborat bo‘lsin').max(180),
  categoryId: z.coerce.number().int().positive(),
  regionId: z.coerce.number().int().positive(),
  districtId: z.coerce.number().int().positive(),
  description: z.string().trim().min(15, 'Tavsif kamida 15 ta belgidan iborat bo‘lsin').max(3000),
  address: z.string().trim().min(4, 'Manzilni aniq kiriting').max(250),
  additionalInfo: z.string().trim().max(1000).optional().or(z.literal('')),
  latitude: z.coerce.number().min(36).max(46, 'O‘zbekiston hududi koordinatasini kiriting'),
  longitude: z.coerce.number().min(55).max(74, 'O‘zbekiston hududi koordinatasini kiriting'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  isPublic: z.boolean().default(true),
  isDuplicateOfId: z.coerce.number().int().positive().nullable().optional(),
});

export const updateReportSchema = z.object({
  title: z.string().trim().min(5).max(180).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  regionId: z.coerce.number().int().positive().optional(),
  districtId: z.coerce.number().int().positive().optional(),
  description: z.string().trim().min(15).max(3000).optional(),
  address: z.string().trim().min(4).max(250).optional(),
  additionalInfo: z.string().trim().max(1000).optional().nullable(),
  latitude: z.coerce.number().min(36).max(46).optional(),
  longitude: z.coerce.number().min(55).max(74).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
});

export const statusTransitionSchema = z.object({
  toStatus: z.enum([
    'submitted',
    'pending_moderation',
    'approved',
    'assigned',
    'in_progress',
    'resolved',
    'rejected',
    'reopened',
  ]),
  reason: z.string().trim().max(1000).optional(),
});

export const assignReportSchema = z.object({
  organizationId: z.coerce.number().int().positive(),
  deadlineAt: z.string().datetime().optional().nullable(),
  notes: z.string().trim().max(1000).optional(),
});

export const createCommentSchema = z.object({
  body: z.string().trim().min(2).max(2000),
  isInternal: z.boolean().default(false),
  isOfficial: z.boolean().default(false),
});

export const createFeedbackSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
  reopenRequested: z.boolean().default(false),
});

export const adminUpdateUserSchema = z.object({
  roleSlug: z.enum(['citizen', 'moderator', 'org_operator', 'super_admin']).optional(),
  isActive: z.boolean().optional(),
  organizationId: z.coerce.number().int().positive().nullable().optional(),
  orgTitle: z.string().trim().max(120).optional(),
});

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5).max(1000),
  email: z.string().trim().email(),
  phone: z.string().trim().min(7).max(30),
  regionId: z.coerce.number().int().positive(),
  districtId: z.coerce.number().int().positive().nullable().optional(),
  serviceCategorySlugs: z.array(z.string()).default([]),
});

export const categoryMutationSchema = z.object({
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  nameUz: z.string().trim().min(2).max(120),
  nameRu: z.string().trim().min(2).max(120),
  nameEn: z.string().trim().min(2).max(120),
  icon: z.string().trim().min(2).max(40).default('Wrench'),
  colorHex: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/).default('#059669'),
  slaHours: z.coerce.number().int().min(1).max(720).default(72),
  isActive: z.boolean().default(true),
});

export const bulkReportActionSchema = z.object({
  reportIds: z.array(z.coerce.number().int().positive()).min(1).max(50),
  action: z.enum(['approve', 'reject', 'assign']),
  organizationId: z.coerce.number().int().positive().optional(),
  reason: z.string().trim().max(500).optional(),
});
