import type { ReportStatus, RoleSlug } from '../shared/types.ts';

export const REPORT_STATUSES: ReportStatus[] = [
  'submitted',
  'pending_moderation',
  'approved',
  'assigned',
  'in_progress',
  'resolved',
  'rejected',
  'reopened',
];

export const EDITABLE_CITIZEN_STATUSES: ReportStatus[] = ['submitted', 'pending_moderation'];

const MODERATOR_TRANSITIONS: Record<ReportStatus, ReportStatus[]> = {
  submitted: ['pending_moderation', 'approved', 'rejected'],
  pending_moderation: ['approved', 'rejected'],
  approved: ['assigned', 'rejected'],
  assigned: ['in_progress', 'resolved', 'rejected'],
  in_progress: ['resolved', 'rejected'],
  resolved: ['reopened'],
  rejected: ['pending_moderation', 'reopened'],
  reopened: ['approved', 'assigned', 'rejected'],
};

const ORG_OPERATOR_TRANSITIONS: Record<ReportStatus, ReportStatus[]> = {
  submitted: [],
  pending_moderation: [],
  approved: [],
  assigned: ['in_progress', 'resolved'],
  in_progress: ['resolved'],
  resolved: [],
  rejected: [],
  reopened: ['in_progress', 'resolved'],
};

export interface TransitionCheckResult {
  allowed: boolean;
  reason?: string;
}

export function canTransitionStatus(params: {
  role: RoleSlug;
  fromStatus: ReportStatus;
  toStatus: ReportStatus;
  isAuthor: boolean;
  isAssignedOrgMember: boolean;
}): TransitionCheckResult {
  const { role, fromStatus, toStatus, isAuthor, isAssignedOrgMember } = params;

  if (fromStatus === toStatus) {
    return { allowed: false, reason: 'Report is already in this status.' };
  }

  if (role === 'super_admin' || role === 'moderator') {
    const allowedTargets = MODERATOR_TRANSITIONS[fromStatus] ?? [];
    if (!allowedTargets.includes(toStatus)) {
      return {
        allowed: false,
        reason: `Transition from ${fromStatus} to ${toStatus} is not permitted.`,
      };
    }
    return { allowed: true };
  }

  if (role === 'org_operator') {
    if (!isAssignedOrgMember) {
      return {
        allowed: false,
        reason: 'Organization operator can only update reports assigned to their organization.',
      };
    }
    const allowedTargets = ORG_OPERATOR_TRANSITIONS[fromStatus] ?? [];
    if (!allowedTargets.includes(toStatus)) {
      return {
        allowed: false,
        reason: `Organization operator cannot transition from ${fromStatus} to ${toStatus}.`,
      };
    }
    return { allowed: true };
  }

  // Citizen can only request reopening of their own resolved report
  if (role === 'citizen') {
    if (isAuthor && fromStatus === 'resolved' && toStatus === 'reopened') {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: 'Citizens cannot change report status directly except reopening their resolved report.',
    };
  }

  return { allowed: false, reason: 'Unauthorized role for status transition.' };
}

export function canUserEditReport(params: {
  role: RoleSlug;
  userId: number;
  authorId: number;
  status: ReportStatus;
}): boolean {
  const { role, userId, authorId, status } = params;
  if (role === 'super_admin' || role === 'moderator') return true;
  return userId === authorId && EDITABLE_CITIZEN_STATUSES.includes(status);
}

export function canUserWithdrawReport(params: {
  role: RoleSlug;
  userId: number;
  authorId: number;
  status: ReportStatus;
}): boolean {
  const { role, userId, authorId, status } = params;
  if (role === 'super_admin') return true;
  return userId === authorId && EDITABLE_CITIZEN_STATUSES.includes(status);
}

export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatTrackingNumber(id: number, date = new Date()): string {
  const year = date.getUTCFullYear();
  const padded = String(id).padStart(6, '0');
  return `TM-${year}-${padded}`;
}
