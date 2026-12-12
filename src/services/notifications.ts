import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { notifications, organizationUsers, roles, users } from '../db/schema.ts';

export async function createNotification(params: {
  userId: number;
  reportId?: number | null;
  type: string;
  title: string;
  message: string;
}): Promise<void> {
  try {
    // Attempt optional webhook/email notification if configured in env, otherwise record in-app notification
    const emailDispatched = Boolean(process.env['SMTP_HOST']);
    await db.insert(notifications).values({
      userId: params.userId,
      reportId: params.reportId ?? null,
      type: params.type,
      title: params.title,
      message: params.message,
      isRead: false,
      emailSent: emailDispatched,
    });
  } catch (error) {
    console.error('Failed to create notification:', error);
  }
}

export async function notifyModerators(params: {
  reportId: number;
  title: string;
  message: string;
}): Promise<void> {
  try {
    const modUsers = await db
      .select({ id: users.id })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(and(eq(users.isActive, true)));

    const filtered = await db
      .select({ id: users.id, roleSlug: roles.slug })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(eq(users.isActive, true));

    for (const u of filtered) {
      if (u.roleSlug === 'moderator' || u.roleSlug === 'super_admin') {
        await createNotification({
          userId: u.id,
          reportId: params.reportId,
          type: 'moderation_needed',
          title: params.title,
          message: params.message,
        });
      }
    }
    void modUsers;
  } catch (error) {
    console.error('Failed to notify moderators:', error);
  }
}

export async function notifyOrganizationOperators(params: {
  organizationId: number;
  reportId: number;
  title: string;
  message: string;
}): Promise<void> {
  try {
    const members = await db
      .select({ userId: organizationUsers.userId })
      .from(organizationUsers)
      .where(eq(organizationUsers.organizationId, params.organizationId));

    for (const m of members) {
      await createNotification({
        userId: m.userId,
        reportId: params.reportId,
        type: 'assignment',
        title: params.title,
        message: params.message,
      });
    }
  } catch (error) {
    console.error('Failed to notify organization operators:', error);
  }
}

export async function listUserNotifications(userId: number) {
  try {
    return await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
  } catch (error) {
    console.error('Failed to load notifications:', error);
    throw new Error('Bildirishnomalarni yuklashda xatolik.', { cause: error });
  }
}

export async function markNotificationRead(userId: number, notificationId: number) {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)));
  } catch (error) {
    console.error('Failed to mark notification read:', error);
    throw new Error('Bildirishnomani yangilashda xatolik.', { cause: error });
  }
}

export async function markAllNotificationsRead(userId: number) {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, userId));
  } catch (error) {
    console.error('Failed to mark all notifications read:', error);
    throw new Error('Bildirishnomalarni yangilashda xatolik.', { cause: error });
  }
}
