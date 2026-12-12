import type { Locale, ReportStatus, RoleSlug } from '../shared/types.ts';

export const STATUS_LABELS: Record<Locale, Record<ReportStatus, string>> = {
  uz: {
    submitted: 'Yuborildi',
    pending_moderation: 'Moderatsiyada',
    approved: 'Tasdiqlandi',
    assigned: 'Tashkilotga biriktirildi',
    in_progress: 'Ijro jarayonida',
    resolved: 'Hal qilindi',
    rejected: 'Rad etildi',
    reopened: 'Qayta ochildi',
  },
  ru: {
    submitted: 'Отправлено',
    pending_moderation: 'На модерации',
    approved: 'Одобрено',
    assigned: 'Назначено организации',
    in_progress: 'В работе',
    resolved: 'Решено',
    rejected: 'Отклонено',
    reopened: 'Открыто повторно',
  },
  en: {
    submitted: 'Submitted',
    pending_moderation: 'Pending moderation',
    approved: 'Approved',
    assigned: 'Assigned',
    in_progress: 'In progress',
    resolved: 'Resolved',
    rejected: 'Rejected',
    reopened: 'Reopened',
  },
};

export const ROLE_LABELS: Record<Locale, Record<RoleSlug, string>> = {
  uz: {
    citizen: 'Fuqaro',
    moderator: 'Moderator',
    org_operator: 'Tashkilot operatori',
    super_admin: 'Super administrator',
  },
  ru: {
    citizen: 'Гражданин',
    moderator: 'Модератор',
    org_operator: 'Оператор организации',
    super_admin: 'Суперадминистратор',
  },
  en: {
    citizen: 'Citizen',
    moderator: 'Moderator',
    org_operator: 'Organization operator',
    super_admin: 'Super administrator',
  },
};

export const UI_COPY = {
  uz: {
    nav: {
      explorer: 'Muammolar',
      map: 'Xarita',
      analytics: 'Statistika',
      workspace: 'Kabinet',
      reportCta: 'Muammo yuborish',
      signIn: 'Kirish',
    },
    hero: {
      eyebrow: 'O‘zbekiston mahallalari uchun raqamli fuqarolik platformasi',
      headline: 'Mahallangizdagi muammolarni ko‘rinadigan va hal etiladigan qiling',
      subtext:
        'Chiqindi to‘planishi, yo‘l nosozligi, ko‘cha yoritish va kommunal muammolarni xaritada belgilang. Mas’ul tashkilotlar ijrosini real vaqtda kuzating.',
      primaryCta: 'Muammo haqida xabar berish',
      secondaryCta: 'Interaktiv xaritani ochish',
    },
    stats: {
      totalReports: 'Jami murojaatlar',
      resolvedReports: 'Hal etilgan',
      resolutionRate: 'Hal etilish ko‘rsatkichi',
      avgResolution: 'O‘rtacha hal etish vaqti',
      unavailable: 'Ma’lumot yetarli emas',
      hoursUnit: 'soat',
    },
    sections: {
      recentTitle: 'So‘nggi mahalla murojaatlari',
      recentEmpty: 'Hozircha tasdiqlangan murojaatlar kiritilmagan. Birinchi bo‘lib mahallangizdagi muammo haqida xabar bering.',
      mapTitle: 'O‘zbekiston bo‘yicha jonli muammolar xaritasi',
      mapSub: 'OpenStreetMap asosidagi interaktiv xarita orqali hududlardagi holatni kuzating.',
      howTitle: 'Platforma qanday ishlaydi',
      benefitsCitizensTitle: 'Fuqarolar uchun imkoniyatlar',
      benefitsOrgsTitle: 'Tashkilotlar va hokimiyatlar uchun',
      faqTitle: 'Ko‘p so‘raladigan savollar',
    },
    common: {
      loading: 'Ma’lumotlar yuklanmoqda...',
      save: 'Saqlash',
      cancel: 'Bekor qilish',
      submit: 'Yuborish',
      searchPlaceholder: 'Sarlavha, manzil yoki kuzatuv raqami...',
      allCategories: 'Barcha toifalar',
      allRegions: 'Barcha hududlar',
      allDistricts: 'Barcha tumanlar',
      allStatuses: 'Barcha holatlar',
      back: 'Orqaga',
      viewDetails: 'Batafsil ko‘rish',
    },
  },
  ru: {
    nav: {
      explorer: 'Обращения',
      map: 'Карта',
      analytics: 'Аналитика',
      workspace: 'Кабинет',
      reportCta: 'Сообщить',
      signIn: 'Войти',
    },
    hero: {
      eyebrow: 'Цифровая гражданская платформа для махаллей Узбекистана',
      headline: 'Сделайте проблемы вашей махалли заметными и решаемыми',
      subtext:
        'Отмечайте на карте стихийные свалки, ямы на дорогах, неисправное освещение и коммунальные аварии. Отслеживайте исполнение службами.',
      primaryCta: 'Сообщить о проблеме',
      secondaryCta: 'Открыть карту',
    },
    stats: {
      totalReports: 'Всего обращений',
      resolvedReports: 'Решено',
      resolutionRate: 'Доля решений',
      avgResolution: 'Среднее время решения',
      unavailable: 'Недостаточно данных',
      hoursUnit: 'ч',
    },
    sections: {
      recentTitle: 'Последние обращения жителей',
      recentEmpty: 'Пока нет опубликованных обращений. Сообщите о первой проблеме в вашей махалле.',
      mapTitle: 'Интерактивная карта проблем по Узбекистану',
      mapSub: 'Мониторинг локальных инцидентов на базе OpenStreetMap.',
      howTitle: 'Как работает платформа',
      benefitsCitizensTitle: 'Преимущества для жителей',
      benefitsOrgsTitle: 'Для коммунальных служб и администраций',
      faqTitle: 'Часто задаваемые вопросы',
    },
    common: {
      loading: 'Загрузка данных...',
      save: 'Сохранить',
      cancel: 'Отмена',
      submit: 'Отправить',
      searchPlaceholder: 'Название, адрес или номер...',
      allCategories: 'Все категории',
      allRegions: 'Все регионы',
      allDistricts: 'Все районы',
      allStatuses: 'Все статусы',
      back: 'Назад',
      viewDetails: 'Подробнее',
    },
  },
  en: {
    nav: {
      explorer: 'Reports',
      map: 'Map',
      analytics: 'Analytics',
      workspace: 'Workspace',
      reportCta: 'Report issue',
      signIn: 'Sign in',
    },
    hero: {
      eyebrow: 'Civic infrastructure platform for Uzbekistan neighborhoods',
      headline: 'Make neighborhood infrastructure problems visible and measurable',
      subtext:
        'Report illegal dumping, damaged roads, broken streetlights, and utility issues with coordinates and track resolution in real time.',
      primaryCta: 'Report a problem',
      secondaryCta: 'Open live map',
    },
    stats: {
      totalReports: 'Total reports',
      resolvedReports: 'Resolved',
      resolutionRate: 'Resolution rate',
      avgResolution: 'Avg resolution time',
      unavailable: 'No resolved cases yet',
      hoursUnit: 'hrs',
    },
    sections: {
      recentTitle: 'Recent neighborhood reports',
      recentEmpty: 'No published reports yet. Submit the first verified issue in your mahalla.',
      mapTitle: 'Live neighborhood map across Uzbekistan',
      mapSub: 'Real-time spatial monitoring powered by OpenStreetMap.',
      howTitle: 'How TozaMahalla works',
      benefitsCitizensTitle: 'Benefits for citizens',
      benefitsOrgsTitle: 'For service organizations & municipalities',
      faqTitle: 'Frequently asked questions',
    },
    common: {
      loading: 'Loading data...',
      save: 'Save',
      cancel: 'Cancel',
      submit: 'Submit',
      searchPlaceholder: 'Title, address, or tracking ID...',
      allCategories: 'All categories',
      allRegions: 'All regions',
      allDistricts: 'All districts',
      allStatuses: 'All statuses',
      back: 'Back',
      viewDetails: 'View details',
    },
  },
} as const;

export function getLocalizedName(
  item: { nameUz: string; nameRu: string; nameEn: string },
  locale: Locale,
): string {
  if (locale === 'ru') return item.nameRu;
  if (locale === 'en') return item.nameEn;
  return item.nameUz;
}
