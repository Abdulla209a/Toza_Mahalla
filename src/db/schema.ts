import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(), // 'citizen' | 'moderator' | 'org_operator' | 'super_admin'
  nameUz: text('name_uz').notNull(),
  nameRu: text('name_ru').notNull(),
  nameEn: text('name_en').notNull(),
  description: text('description').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull().unique(),
    fullName: text('full_name').notNull(),
    phone: text('phone'),
    avatarUrl: text('avatar_url'),
    roleId: integer('role_id')
      .references(() => roles.id)
      .notNull(),
    passwordHash: text('password_hash'),
    isEmailVerified: boolean('is_email_verified').default(false).notNull(),
    emailVerificationTokenHash: text('email_verification_token_hash'),
    emailVerificationExpiresAt: timestamp('email_verification_expires_at'),
    passwordResetTokenHash: text('password_reset_token_hash'),
    passwordResetExpiresAt: timestamp('password_reset_expires_at'),
    preferredLocale: text('preferred_locale').default('uz').notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('users_role_id_idx').on(table.roleId),
    index('users_email_idx').on(table.email),
  ],
);

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  nameUz: text('name_uz').notNull(),
  nameRu: text('name_ru').notNull(),
  nameEn: text('name_en').notNull(),
  icon: text('icon').notNull(),
  colorHex: text('color_hex').notNull(),
  slaHours: integer('sla_hours').default(72).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const regions = pgTable('regions', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  nameUz: text('name_uz').notNull(),
  nameRu: text('name_ru').notNull(),
  nameEn: text('name_en').notNull(),
  centerLat: doublePrecision('center_lat').notNull(),
  centerLng: doublePrecision('center_lng').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const districts = pgTable(
  'districts',
  {
    id: serial('id').primaryKey(),
    regionId: integer('region_id')
      .references(() => regions.id, { onDelete: 'cascade' })
      .notNull(),
    nameUz: text('name_uz').notNull(),
    nameRu: text('name_ru').notNull(),
    nameEn: text('name_en').notNull(),
    centerLat: doublePrecision('center_lat').notNull(),
    centerLng: doublePrecision('center_lng').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('districts_region_id_idx').on(table.regionId),
    uniqueIndex('districts_region_name_idx').on(table.regionId, table.nameUz),
  ],
);

export const organizations = pgTable(
  'organizations',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    description: text('description').notNull(),
    email: text('email').notNull(),
    phone: text('phone').notNull(),
    regionId: integer('region_id')
      .references(() => regions.id)
      .notNull(),
    districtId: integer('district_id').references(() => districts.id),
    serviceCategorySlugs: jsonb('service_category_slugs').$type<string[]>().default([]).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('organizations_region_id_idx').on(table.regionId)],
);

export const organizationUsers = pgTable(
  'organization_users',
  {
    id: serial('id').primaryKey(),
    organizationId: integer('organization_id')
      .references(() => organizations.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').default('Operator').notNull(),
    isLead: boolean('is_lead').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('org_users_org_user_uidx').on(table.organizationId, table.userId),
    index('org_users_user_id_idx').on(table.userId),
  ],
);

export const reports = pgTable(
  'reports',
  {
    id: serial('id').primaryKey(),
    trackingNumber: text('tracking_number').notNull().unique(),
    authorId: integer('author_id')
      .references(() => users.id)
      .notNull(),
    categoryId: integer('category_id')
      .references(() => categories.id)
      .notNull(),
    regionId: integer('region_id')
      .references(() => regions.id)
      .notNull(),
    districtId: integer('district_id')
      .references(() => districts.id)
      .notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    address: text('address').notNull(),
    additionalInfo: text('additional_info'),
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
    status: text('status').default('pending_moderation').notNull(),
    priority: text('priority').default('medium').notNull(),
    isPublic: boolean('is_public').default(true).notNull(),
    isDuplicateOfId: integer('is_duplicate_of_id'),
    assignedOrgId: integer('assigned_org_id').references(() => organizations.id),
    deadlineAt: timestamp('deadline_at'),
    resolvedAt: timestamp('resolved_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('reports_status_idx').on(table.status),
    index('reports_category_idx').on(table.categoryId),
    index('reports_region_idx').on(table.regionId),
    index('reports_district_idx').on(table.districtId),
    index('reports_author_idx').on(table.authorId),
    index('reports_assigned_org_idx').on(table.assignedOrgId),
    index('reports_created_at_idx').on(table.createdAt),
    index('reports_coords_idx').on(table.latitude, table.longitude),
  ],
);

export const reportImages = pgTable(
  'report_images',
  {
    id: serial('id').primaryKey(),
    reportId: integer('report_id')
      .references(() => reports.id, { onDelete: 'cascade' })
      .notNull(),
    uploadedById: integer('uploaded_by_id')
      .references(() => users.id)
      .notNull(),
    imageType: text('image_type').default('initial').notNull(), // 'initial' | 'resolution'
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSize: integer('file_size').notNull(),
    url: text('url').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('report_images_report_id_idx').on(table.reportId)],
);

export const reportAssignments = pgTable(
  'report_assignments',
  {
    id: serial('id').primaryKey(),
    reportId: integer('report_id')
      .references(() => reports.id, { onDelete: 'cascade' })
      .notNull(),
    organizationId: integer('organization_id')
      .references(() => organizations.id)
      .notNull(),
    assignedById: integer('assigned_by_id')
      .references(() => users.id)
      .notNull(),
    deadlineAt: timestamp('deadline_at'),
    notes: text('notes'),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('report_assignments_report_id_idx').on(table.reportId),
    index('report_assignments_org_id_idx').on(table.organizationId),
  ],
);

export const reportStatusHistory = pgTable(
  'report_status_history',
  {
    id: serial('id').primaryKey(),
    reportId: integer('report_id')
      .references(() => reports.id, { onDelete: 'cascade' })
      .notNull(),
    changedById: integer('changed_by_id')
      .references(() => users.id)
      .notNull(),
    fromStatus: text('from_status'),
    toStatus: text('to_status').notNull(),
    reason: text('reason'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('report_status_history_report_id_idx').on(table.reportId)],
);

export const reportComments = pgTable(
  'report_comments',
  {
    id: serial('id').primaryKey(),
    reportId: integer('report_id')
      .references(() => reports.id, { onDelete: 'cascade' })
      .notNull(),
    authorId: integer('author_id')
      .references(() => users.id)
      .notNull(),
    body: text('body').notNull(),
    isInternal: boolean('is_internal').default(false).notNull(),
    isOfficial: boolean('is_official').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('report_comments_report_id_idx').on(table.reportId)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    reportId: integer('report_id').references(() => reports.id, { onDelete: 'set null' }),
    type: text('type').notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    isRead: boolean('is_read').default(false).notNull(),
    emailSent: boolean('email_sent').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('notifications_user_id_idx').on(table.userId),
    index('notifications_is_read_idx').on(table.userId, table.isRead),
  ],
);

export const feedback = pgTable(
  'feedback',
  {
    id: serial('id').primaryKey(),
    reportId: integer('report_id')
      .references(() => reports.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    rating: integer('rating').notNull(),
    comment: text('comment'),
    reopenRequested: boolean('reopen_requested').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('feedback_report_id_idx').on(table.reportId)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorId: integer('actor_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}).notNull(),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('audit_logs_actor_idx').on(table.actorId),
    index('audit_logs_entity_idx').on(table.entityType, table.entityId),
    index('audit_logs_created_at_idx').on(table.createdAt),
  ],
);

export const platformSettings = pgTable('platform_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull(),
  updatedById: integer('updated_by_id').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Drizzle Relations
export const rolesRelations = relations(roles, ({ many }) => ({
  users: many(users),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  role: one(roles, {
    fields: [users.roleId],
    references: [roles.id],
  }),
  reports: many(reports),
  notifications: many(notifications),
  organizationMemberships: many(organizationUsers),
}));

export const regionsRelations = relations(regions, ({ many }) => ({
  districts: many(districts),
  organizations: many(organizations),
  reports: many(reports),
}));

export const districtsRelations = relations(districts, ({ one, many }) => ({
  region: one(regions, {
    fields: [districts.regionId],
    references: [regions.id],
  }),
  reports: many(reports),
}));

export const organizationsRelations = relations(organizations, ({ one, many }) => ({
  region: one(regions, {
    fields: [organizations.regionId],
    references: [regions.id],
  }),
  district: one(districts, {
    fields: [organizations.districtId],
    references: [districts.id],
  }),
  members: many(organizationUsers),
  assignments: many(reportAssignments),
}));

export const organizationUsersRelations = relations(organizationUsers, ({ one }) => ({
  organization: one(organizations, {
    fields: [organizationUsers.organizationId],
    references: [organizations.id],
  }),
  user: one(users, {
    fields: [organizationUsers.userId],
    references: [users.id],
  }),
}));

export const reportsRelations = relations(reports, ({ one, many }) => ({
  author: one(users, {
    fields: [reports.authorId],
    references: [users.id],
  }),
  category: one(categories, {
    fields: [reports.categoryId],
    references: [categories.id],
  }),
  region: one(regions, {
    fields: [reports.regionId],
    references: [regions.id],
  }),
  district: one(districts, {
    fields: [reports.districtId],
    references: [districts.id],
  }),
  assignedOrganization: one(organizations, {
    fields: [reports.assignedOrgId],
    references: [organizations.id],
  }),
  images: many(reportImages),
  assignments: many(reportAssignments),
  statusHistory: many(reportStatusHistory),
  comments: many(reportComments),
  feedbackList: many(feedback),
}));
