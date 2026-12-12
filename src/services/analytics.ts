import { eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  categories,
  districts,
  organizations,
  regions,
  reports,
  users,
} from '../db/schema.ts';
import type { AnalyticsOverviewDTO } from '../shared/types.ts';

export async function getAnalyticsOverview(): Promise<AnalyticsOverviewDTO> {
  try {
    const [countsRow] = await db
      .select({
        totalReports: sql<number>`count(*)::int`,
        pendingModeration: sql<number>`count(*) filter (where ${reports.status} in ('submitted', 'pending_moderation'))::int`,
        inProgressReports: sql<number>`count(*) filter (where ${reports.status} in ('approved', 'assigned', 'in_progress', 'reopened'))::int`,
        resolvedReports: sql<number>`count(*) filter (where ${reports.status} = 'resolved')::int`,
        rejectedReports: sql<number>`count(*) filter (where ${reports.status} = 'rejected')::int`,
        avgResolutionHours: sql<number | null>`avg(extract(epoch from (${reports.resolvedAt} - ${reports.createdAt})) / 3600.0) filter (where ${reports.status} = 'resolved' and ${reports.resolvedAt} is not null)`,
      })
      .from(reports);

    const [userCountRow] = await db
      .select({ totalUsers: sql<number>`count(*)::int` })
      .from(users);

    const [orgCountRow] = await db
      .select({ totalOrganizations: sql<number>`count(*)::int` })
      .from(organizations);

    const totalReports = countsRow?.totalReports ?? 0;
    const resolvedReports = countsRow?.resolvedReports ?? 0;
    const resolutionRatePercent =
      totalReports > 0 ? Math.round((resolvedReports / totalReports) * 1000) / 10 : null;
    const avgResolutionHours =
      countsRow?.avgResolutionHours !== null && countsRow?.avgResolutionHours !== undefined
        ? Math.round(Number(countsRow.avgResolutionHours) * 10) / 10
        : null;

    const byCategoryRows = await db
      .select({
        categoryId: categories.id,
        slug: categories.slug,
        nameUz: categories.nameUz,
        nameRu: categories.nameRu,
        nameEn: categories.nameEn,
        colorHex: categories.colorHex,
        count: sql<number>`count(${reports.id})::int`,
        resolvedCount: sql<number>`count(${reports.id}) filter (where ${reports.status} = 'resolved')::int`,
      })
      .from(categories)
      .leftJoin(reports, eq(reports.categoryId, categories.id))
      .groupBy(categories.id)
      .orderBy(sql`count(${reports.id}) desc`, categories.sortOrder);

    const byRegionRows = await db
      .select({
        regionId: regions.id,
        nameUz: regions.nameUz,
        nameRu: regions.nameRu,
        nameEn: regions.nameEn,
        count: sql<number>`count(${reports.id})::int`,
        resolvedCount: sql<number>`count(${reports.id}) filter (where ${reports.status} = 'resolved')::int`,
      })
      .from(regions)
      .leftJoin(reports, eq(reports.regionId, regions.id))
      .groupBy(regions.id)
      .orderBy(sql`count(${reports.id}) desc`, regions.nameUz);

    const byDistrictRows = await db
      .select({
        districtId: districts.id,
        districtNameUz: districts.nameUz,
        regionNameUz: regions.nameUz,
        count: sql<number>`count(${reports.id})::int`,
        resolvedCount: sql<number>`count(${reports.id}) filter (where ${reports.status} = 'resolved')::int`,
      })
      .from(districts)
      .innerJoin(regions, eq(districts.regionId, regions.id))
      .innerJoin(reports, eq(reports.districtId, districts.id))
      .groupBy(districts.id, regions.nameUz)
      .orderBy(sql`count(${reports.id}) desc`)
      .limit(12);

    const monthlyRows = await db
      .select({
        month: sql<string>`to_char(date_trunc('month', ${reports.createdAt}), 'YYYY-MM')`,
        total: sql<number>`count(*)::int`,
        resolved: sql<number>`count(*) filter (where ${reports.status} = 'resolved')::int`,
      })
      .from(reports)
      .groupBy(sql`date_trunc('month', ${reports.createdAt})`)
      .orderBy(sql`date_trunc('month', ${reports.createdAt}) asc`)
      .limit(12);

    const orgPerfRows = await db
      .select({
        organizationId: organizations.id,
        name: organizations.name,
        assignedCount: sql<number>`count(${reports.id})::int`,
        resolvedCount: sql<number>`count(${reports.id}) filter (where ${reports.status} = 'resolved')::int`,
        avgHours: sql<number | null>`avg(extract(epoch from (${reports.resolvedAt} - ${reports.createdAt})) / 3600.0) filter (where ${reports.status} = 'resolved' and ${reports.resolvedAt} is not null)`,
      })
      .from(organizations)
      .leftJoin(reports, eq(reports.assignedOrgId, organizations.id))
      .groupBy(organizations.id)
      .orderBy(sql`count(${reports.id}) desc`, organizations.name);

    return {
      totalReports,
      pendingModeration: countsRow?.pendingModeration ?? 0,
      inProgressReports: countsRow?.inProgressReports ?? 0,
      resolvedReports,
      rejectedReports: countsRow?.rejectedReports ?? 0,
      totalUsers: userCountRow?.totalUsers ?? 0,
      totalOrganizations: orgCountRow?.totalOrganizations ?? 0,
      resolutionRatePercent,
      avgResolutionHours,
      byCategory: byCategoryRows,
      byRegion: byRegionRows,
      byDistrict: byDistrictRows,
      monthlyTrends: monthlyRows,
      organizationPerformance: orgPerfRows.map((o) => ({
        organizationId: o.organizationId,
        name: o.name,
        assignedCount: o.assignedCount,
        resolvedCount: o.resolvedCount,
        avgHours: o.avgHours !== null ? Math.round(Number(o.avgHours) * 10) / 10 : null,
      })),
    };
  } catch (error) {
    console.error('Analytics query failed:', error);
    throw new Error('Statistika ma’lumotlarini yuklashda xatolik.', { cause: error });
  }
}
