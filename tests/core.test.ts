import { describe, expect, it } from 'vitest';
import path from 'path';
import {
  detectValidImageMime,
  hashPassword,
  resolveSafeUploadPath,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from '../src/lib/security.ts';
import {
  createReportSchema,
  registerSchema,
  statusTransitionSchema,
} from '../src/lib/validation.ts';
import {
  canTransitionStatus,
  canUserEditReport,
  canUserWithdrawReport,
  formatTrackingNumber,
  haversineDistanceMeters,
} from '../src/lib/workflow.ts';

describe('Authentication & Security Safeguards', () => {
  it('hashes and verifies passwords with per-user salt', () => {
    const h1 = hashPassword('TozaMahalla2026!');
    const h2 = hashPassword('TozaMahalla2026!');
    expect(h1).not.toEqual(h2);
    expect(verifyPassword('TozaMahalla2026!', h1)).toBe(true);
    expect(verifyPassword('WrongPassword', h1)).toBe(false);
  });

  it('signs and verifies HMAC session tokens and rejects tampering', () => {
    const token = signSessionToken('user_123', 'citizen@uz.test', 3600);
    const decoded = verifySessionToken(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.uid).toBe('user_123');

    const tampered = `${token.slice(0, -3)}xxx`;
    expect(verifySessionToken(tampered)).toBeNull();
  });

  it('validates image magic bytes and rejects non-image payloads', () => {
    const jpegBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
    const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const webpBuf = Buffer.from('RIFF1234WEBP', 'ascii');
    const htmlBuf = Buffer.from('<html><script>alert(1)</script></html>', 'utf8');

    expect(detectValidImageMime(jpegBuf)).toBe('image/jpeg');
    expect(detectValidImageMime(pngBuf)).toBe('image/png');
    expect(detectValidImageMime(webpBuf)).toBe('image/webp');
    expect(detectValidImageMime(htmlBuf)).toBeNull();
  });

  it('prevents directory traversal in upload path resolution', () => {
    const baseDir = path.resolve('/tmp/tozamahalla-uploads');
    const safe = resolveSafeUploadPath(baseDir, '../../etc/passwd');
    expect(safe).toBe(path.join(baseDir, 'passwd'));
  });
});

describe('Report Lifecycle & RBAC Business Rules', () => {
  it('allows citizen edit/withdraw only in submitted or pending_moderation', () => {
    expect(
      canUserEditReport({
        role: 'citizen',
        userId: 10,
        authorId: 10,
        status: 'pending_moderation',
      }),
    ).toBe(true);

    expect(
      canUserEditReport({
        role: 'citizen',
        userId: 10,
        authorId: 10,
        status: 'in_progress',
      }),
    ).toBe(false);

    expect(
      canUserWithdrawReport({
        role: 'citizen',
        userId: 10,
        authorId: 99,
        status: 'pending_moderation',
      }),
    ).toBe(false);
  });

  it('enforces strict role-based status transitions', () => {
    // Citizen cannot approve a report
    expect(
      canTransitionStatus({
        role: 'citizen',
        fromStatus: 'pending_moderation',
        toStatus: 'approved',
        isAuthor: true,
        isAssignedOrgMember: false,
      }).allowed,
    ).toBe(false);

    // Citizen can reopen their own resolved report
    expect(
      canTransitionStatus({
        role: 'citizen',
        fromStatus: 'resolved',
        toStatus: 'reopened',
        isAuthor: true,
        isAssignedOrgMember: false,
      }).allowed,
    ).toBe(true);

    // Organization operator cannot update unassigned report
    expect(
      canTransitionStatus({
        role: 'org_operator',
        fromStatus: 'assigned',
        toStatus: 'in_progress',
        isAuthor: false,
        isAssignedOrgMember: false,
      }).allowed,
    ).toBe(false);

    // Assigned organization operator can progress and resolve
    expect(
      canTransitionStatus({
        role: 'org_operator',
        fromStatus: 'assigned',
        toStatus: 'in_progress',
        isAuthor: false,
        isAssignedOrgMember: true,
      }).allowed,
    ).toBe(true);

    // Moderator can approve pending report
    expect(
      canTransitionStatus({
        role: 'moderator',
        fromStatus: 'pending_moderation',
        toStatus: 'approved',
        isAuthor: false,
        isAssignedOrgMember: false,
      }).allowed,
    ).toBe(true);
  });

  it('formats tracking numbers and calculates geospatial distances accurately', () => {
    expect(formatTrackingNumber(42, new Date('2026-06-01T00:00:00Z'))).toBe('TM-2026-000042');
    const dist = haversineDistanceMeters(41.311081, 69.240562, 41.311981, 69.240562);
    expect(dist).toBeGreaterThan(90);
    expect(dist).toBeLessThan(110);
  });
});

describe('API Input Validation (Zod)', () => {
  it('validates Uzbekistan coordinate boundaries and required fields on report submission', () => {
    const valid = createReportSchema.safeParse({
      title: 'Ko‘cha chiroqlari ishlamayapti',
      categoryId: 4,
      regionId: 1,
      districtId: 1,
      description: 'Chilonzor 5-mavze bo‘ylab 6 ta ko‘cha chirog‘i bir haftadan beri yonmayapti.',
      address: 'Chilonzor 5-mavze, 12-uy',
      latitude: 41.28,
      longitude: 69.21,
    });
    expect(valid.success).toBe(true);

    const outsideUzbekistan = createReportSchema.safeParse({
      title: 'Ko‘cha chiroqlari',
      categoryId: 4,
      regionId: 1,
      districtId: 1,
      description: 'Yetarlicha uzun tavsif matni bu yerda yozilgan.',
      address: 'Manzil',
      latitude: 10.0,
      longitude: 10.0,
    });
    expect(outsideUzbekistan.success).toBe(false);
  });

  it('rejects weak passwords on registration and invalid statuses', () => {
    expect(
      registerSchema.safeParse({
        fullName: 'Alisher',
        email: 'alisher@example.uz',
        password: '123',
      }).success,
    ).toBe(false);

    expect(statusTransitionSchema.safeParse({ toStatus: 'deleted_invalid' }).success).toBe(false);
  });
});
