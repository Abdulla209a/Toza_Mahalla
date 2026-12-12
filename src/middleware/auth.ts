import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { ensureSeedReferenceData } from '../db/seed.ts';
import { organizationUsers, organizations, roles, users } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../lib/security.ts';
import type { Locale, RoleSlug } from '../shared/types.ts';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  roleSlug: RoleSlug;
  roleNameUz: string;
  isEmailVerified: boolean;
  preferredLocale: Locale;
  isActive: boolean;
  organizationIds: number[];
  organizations: Array<{
    id: number;
    name: string;
    slug: string;
    title: string;
    isLead: boolean;
  }>;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

function isConfiguredAdminEmail(email: string): boolean {
  const configured = (process.env['ADMIN_EMAILS'] || 'abdullaatajanovv@gmail.com')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return configured.includes(email.toLowerCase());
}

async function resolveUserFromToken(token: string): Promise<AuthenticatedUser | null> {
  await ensureSeedReferenceData();

  let uid: string | null = null;
  let email: string | null = null;
  let name: string | null = null;
  let avatarUrl: string | null = null;
  let emailVerified = false;
  let isFirebaseUser = false;

  // 1. Check custom HMAC session token first if formatted as 2-part payload.sig
  if (token.split('.').length === 2) {
    const payload = verifySessionToken(token);
    if (payload) {
      uid = payload.uid;
      email = payload.email;
    }
  } else {
    // 2. Verify Firebase ID Token cryptographically
    try {
      const decoded = await adminAuth.verifyIdToken(token);
      uid = decoded.uid;
      email = decoded.email ?? null;
      name = decoded.name ?? null;
      avatarUrl = decoded.picture ?? null;
      emailVerified = Boolean(decoded.email_verified);
      isFirebaseUser = true;
    } catch {
      return null;
    }
  }

  if (!uid || !email) return null;

  // Fetch or upsert user atomically
  let [userRow] = await db.select().from(users).where(eq(users.uid, uid));

  if (!userRow && isFirebaseUser) {
    // Check if an email account already existed with same email (link Firebase UID)
    const [existingByEmail] = await db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()));

    if (existingByEmail) {
      const [updated] = await db
        .update(users)
        .set({
          uid,
          avatarUrl: avatarUrl || existingByEmail.avatarUrl,
          isEmailVerified: emailVerified || existingByEmail.isEmailVerified,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existingByEmail.id))
        .returning();
      userRow = updated;
    } else {
      const targetRoleSlug: RoleSlug = isConfiguredAdminEmail(email) ? 'super_admin' : 'citizen';
      const [roleRow] = await db.select().from(roles).where(eq(roles.slug, targetRoleSlug));
      if (!roleRow) {
        throw new Error('Default role missing in database.');
      }

      const [inserted] = await db
        .insert(users)
        .values({
          uid,
          email: email.toLowerCase(),
          fullName: name || email.split('@')[0] || 'Foydalanuvchi',
          avatarUrl,
          roleId: roleRow.id,
          isEmailVerified: emailVerified,
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            email: email.toLowerCase(),
            isEmailVerified: emailVerified,
            updatedAt: new Date(),
          },
        })
        .returning();
      userRow = inserted;
    }
  }

  if (!userRow || !userRow.isActive) return null;

  // Ensure configured admin email retains super_admin if needed
  const [roleRow] = await db.select().from(roles).where(eq(roles.id, userRow.roleId));
  let roleSlug = (roleRow?.slug as RoleSlug) || 'citizen';
  let roleNameUz = roleRow?.nameUz || 'Fuqaro';

  if (isConfiguredAdminEmail(userRow.email) && roleSlug !== 'super_admin') {
    const [superRole] = await db.select().from(roles).where(eq(roles.slug, 'super_admin'));
    if (superRole) {
      await db.update(users).set({ roleId: superRole.id }).where(eq(users.id, userRow.id));
      roleSlug = 'super_admin';
      roleNameUz = superRole.nameUz;
    }
  }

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

  return {
    id: userRow.id,
    uid: userRow.uid,
    email: userRow.email,
    fullName: userRow.fullName,
    phone: userRow.phone,
    avatarUrl: userRow.avatarUrl,
    roleSlug,
    roleNameUz,
    isEmailVerified: userRow.isEmailVerified,
    preferredLocale: (userRow.preferredLocale as Locale) || 'uz',
    isActive: userRow.isActive,
    organizationIds: orgRows.map((o) => o.id),
    organizations: orgRows,
  };
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Avtorizatsiya talab qilinadi.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Token bo‘sh.' });
    return;
  }

  try {
    const authUser = await resolveUserFromToken(token);
    if (!authUser) {
      res.status(401).json({ error: 'Yaroqsiz yoki muddati o‘tgan sessiya.' });
      return;
    }
    req.authUser = authUser;
    next();
  } catch (error) {
    console.error('Auth verification error:', error);
    res.status(401).json({ error: 'Autentifikatsiya xatoligi.' });
  }
}

export async function optionalAuth(
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      try {
        const authUser = await resolveUserFromToken(token);
        if (authUser) {
          req.authUser = authUser;
        }
      } catch {
        // Ignore invalid optional auth
      }
    }
  }
  next();
}

export function requireRole(...allowedRoles: RoleSlug[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Avtorizatsiya talab qilinadi.' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.roleSlug)) {
      res.status(403).json({ error: 'Ushbu amal uchun ruxsatingiz yetarli emas.' });
      return;
    }
    next();
  };
}
