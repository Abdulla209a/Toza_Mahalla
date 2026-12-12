export type Locale = 'uz' | 'ru' | 'en';

export type RoleSlug = 'citizen' | 'moderator' | 'org_operator' | 'super_admin';

export type ReportStatus =
  | 'submitted'
  | 'pending_moderation'
  | 'approved'
  | 'assigned'
  | 'in_progress'
  | 'resolved'
  | 'rejected'
  | 'reopened';

export type ReportPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface RoleDTO {
  id: number;
  slug: RoleSlug;
  nameUz: string;
  nameRu: string;
  nameEn: string;
  description: string;
}

export interface UserDTO {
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
  organizations: Array<{
    id: number;
    name: string;
    slug: string;
    title: string;
    isLead: boolean;
  }>;
  createdAt: string;
}

export interface CategoryDTO {
  id: number;
  slug: string;
  nameUz: string;
  nameRu: string;
  nameEn: string;
  icon: string;
  colorHex: string;
  slaHours: number;
  isActive: boolean;
  sortOrder: number;
}

export interface RegionDTO {
  id: number;
  code: string;
  nameUz: string;
  nameRu: string;
  nameEn: string;
  centerLat: number;
  centerLng: number;
}

export interface DistrictDTO {
  id: number;
  regionId: number;
  nameUz: string;
  nameRu: string;
  nameEn: string;
  centerLat: number;
  centerLng: number;
}

export interface OrganizationDTO {
  id: number;
  name: string;
  slug: string;
  description: string;
  email: string;
  phone: string;
  regionId: number;
  regionNameUz?: string;
  districtId: number | null;
  serviceCategorySlugs: string[];
  isActive: boolean;
  createdAt: string;
}

export interface ReportImageDTO {
  id: number;
  imageType: 'initial' | 'resolution';
  fileName: string;
  mimeType: string;
  fileSize: number;
  url: string;
  createdAt: string;
}

export interface ReportCommentDTO {
  id: number;
  authorId: number;
  authorName: string;
  authorRole: RoleSlug;
  body: string;
  isInternal: boolean;
  isOfficial: boolean;
  createdAt: string;
}

export interface ReportHistoryDTO {
  id: number;
  fromStatus: ReportStatus | null;
  toStatus: ReportStatus;
  reason: string | null;
  changedByName: string;
  changedByRole: RoleSlug;
  createdAt: string;
}

export interface ReportFeedbackDTO {
  id: number;
  userId: number;
  userName: string;
  rating: number;
  comment: string | null;
  reopenRequested: boolean;
  createdAt: string;
}

export interface ReportListItemDTO {
  id: number;
  trackingNumber: string;
  title: string;
  description: string;
  address: string;
  latitude: number;
  longitude: number;
  status: ReportStatus;
  priority: ReportPriority;
  isPublic: boolean;
  category: CategoryDTO;
  region: RegionDTO;
  district: DistrictDTO;
  authorName: string;
  authorId: number;
  assignedOrganization: { id: number; name: string; slug: string } | null;
  images: ReportImageDTO[];
  deadlineAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReportDetailDTO extends ReportListItemDTO {
  additionalInfo: string | null;
  isDuplicateOfId: number | null;
  history: ReportHistoryDTO[];
  comments: ReportCommentDTO[];
  feedbackList: ReportFeedbackDTO[];
}

export interface NotificationDTO {
  id: number;
  reportId: number | null;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  emailSent: boolean;
  createdAt: string;
}

export interface AnalyticsOverviewDTO {
  totalReports: number;
  pendingModeration: number;
  inProgressReports: number;
  resolvedReports: number;
  rejectedReports: number;
  totalUsers: number;
  totalOrganizations: number;
  resolutionRatePercent: number | null;
  avgResolutionHours: number | null;
  byCategory: Array<{
    categoryId: number;
    slug: string;
    nameUz: string;
    nameRu: string;
    nameEn: string;
    colorHex: string;
    count: number;
    resolvedCount: number;
  }>;
  byRegion: Array<{
    regionId: number;
    nameUz: string;
    nameRu: string;
    nameEn: string;
    count: number;
    resolvedCount: number;
  }>;
  byDistrict: Array<{
    districtId: number;
    districtNameUz: string;
    regionNameUz: string;
    count: number;
    resolvedCount: number;
  }>;
  monthlyTrends: Array<{
    month: string;
    total: number;
    resolved: number;
  }>;
  organizationPerformance: Array<{
    organizationId: number;
    name: string;
    assignedCount: number;
    resolvedCount: number;
    avgHours: number | null;
  }>;
}
