import { eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  categories,
  districts,
  organizations,
  platformSettings,
  regions,
  roles,
} from './schema.ts';

const ROLE_SEEDS = [
  {
    slug: 'citizen',
    nameUz: 'Fuqaro',
    nameRu: 'Гражданин',
    nameEn: 'Citizen',
    description: 'Mahalla muammolarini xabar qiluvchi va kuzatuvchi fuqaro.',
  },
  {
    slug: 'moderator',
    nameUz: 'Moderator',
    nameRu: 'Модератор',
    nameEn: 'Moderator',
    description: 'Murojaatlarni tekshiruvchi, tasdiqlovchi va tashkilotlarga yo‘naltiruvchi mutaxassis.',
  },
  {
    slug: 'org_operator',
    nameUz: 'Tashkilot operatori',
    nameRu: 'Оператор организации',
    nameEn: 'Organization Operator',
    description: 'Mas’ul xizmat tashkiloti nomidan biriktirilgan muammolarni hal etuvchi operator.',
  },
  {
    slug: 'super_admin',
    nameUz: 'Super administrator',
    nameRu: 'Суперадминистратор',
    nameEn: 'Super Administrator',
    description: 'Platforma boshqaruvi, foydalanuvchilar, rollar va tizim sozlamalari egasi.',
  },
];

const CATEGORY_SEEDS = [
  {
    slug: 'illegal-dumping',
    nameUz: 'Noqonuniy chiqindi tashlash',
    nameRu: 'Незаконный сброс мусора',
    nameEn: 'Illegal Garbage Dumping',
    icon: 'Trash2',
    colorHex: '#DC2626',
    slaHours: 48,
    sortOrder: 1,
  },
  {
    slug: 'overflowing-bins',
    nameUz: "To'lib ketgan chiqindi konteynerlari",
    nameRu: 'Переполненные контейнеры',
    nameEn: 'Overflowing Trash Containers',
    icon: 'PackageOpen',
    colorHex: '#D97706',
    slaHours: 24,
    sortOrder: 2,
  },
  {
    slug: 'damaged-roads',
    nameUz: "Shikastlangan yo'llar",
    nameRu: 'Повреждённые дороги',
    nameEn: 'Damaged Roads',
    icon: 'Construction',
    colorHex: '#B45309',
    slaHours: 120,
    sortOrder: 3,
  },
  {
    slug: 'broken-streetlights',
    nameUz: "Ishlamaydigan ko'cha chiroqlari",
    nameRu: 'Неисправное уличное освещение',
    nameEn: 'Broken Streetlights',
    icon: 'LightbulbOff',
    colorHex: '#CA8A04',
    slaHours: 48,
    sortOrder: 4,
  },
  {
    slug: 'water-supply',
    nameUz: 'Ichimlik suvi muammolari',
    nameRu: 'Проблемы с водоснабжением',
    nameEn: 'Water Supply Problems',
    icon: 'Droplets',
    colorHex: '#0284C7',
    slaHours: 24,
    sortOrder: 5,
  },
  {
    slug: 'sewage-issues',
    nameUz: 'Kanalizatsiya muammolari',
    nameRu: 'Проблемы с канализацией',
    nameEn: 'Sewage Problems',
    icon: 'Waves',
    colorHex: '#4F46E5',
    slaHours: 24,
    sortOrder: 6,
  },
  {
    slug: 'air-pollution',
    nameUz: 'Havo ifloslanishi',
    nameRu: 'Загрязнение воздуха',
    nameEn: 'Air Pollution',
    icon: 'Wind',
    colorHex: '#7C3AED',
    slaHours: 48,
    sortOrder: 7,
  },
  {
    slug: 'public-area-damage',
    nameUz: 'Jamoat hududi shikastlanishi',
    nameRu: 'Повреждение общественных зон',
    nameEn: 'Public Area Damage',
    icon: 'Trees',
    colorHex: '#059669',
    slaHours: 72,
    sortOrder: 8,
  },
  {
    slug: 'other-infrastructure',
    nameUz: 'Boshqa infratuzilma muammolari',
    nameRu: 'Другие проблемы инфраструктуры',
    nameEn: 'Other Infrastructure Problems',
    icon: 'Wrench',
    colorHex: '#475569',
    slaHours: 96,
    sortOrder: 9,
  },
];

const REGION_SEEDS = [
  {
    code: 'TAS',
    nameUz: 'Toshkent shahri',
    nameRu: 'Город Ташкент',
    nameEn: 'Tashkent City',
    centerLat: 41.311081,
    centerLng: 69.240562,
    districts: [
      { nameUz: 'Chilonzor tumani', nameRu: 'Чиланзарский район', nameEn: 'Chilanzar District', lat: 41.2742, lng: 69.2044 },
      { nameUz: 'Yunusobod tumani', nameRu: 'Юнусабадский район', nameEn: 'Yunusabad District', lat: 41.3645, lng: 69.289 },
      { nameUz: 'Mirzo Ulug‘bek tumani', nameRu: 'Мирзо-Улугбекский район', nameEn: 'Mirzo Ulugbek District', lat: 41.3358, lng: 69.3364 },
      { nameUz: 'Shayxontohur tumani', nameRu: 'Шайхантахурский район', nameEn: 'Shaykhantakhur District', lat: 41.3266, lng: 69.2285 },
      { nameUz: 'Yakkasaroy tumani', nameRu: 'Яккасарайский район', nameEn: 'Yakkasaray District', lat: 41.2856, lng: 69.2602 },
      { nameUz: 'Mirobod tumani', nameRu: 'Мирабадский район', nameEn: 'Mirabad District', lat: 41.2925, lng: 69.2869 },
      { nameUz: 'Olmazor tumani', nameRu: 'Алмазарский район', nameEn: 'Almazar District', lat: 41.3511, lng: 69.2169 },
      { nameUz: 'Uchtepa tumani', nameRu: 'Учтепинский район', nameEn: 'Uchtepa District', lat: 41.2981, lng: 69.1704 },
      { nameUz: 'Sergeli tumani', nameRu: 'Сергелийский район', nameEn: 'Sergeli District', lat: 41.2194, lng: 69.2197 },
      { nameUz: 'Yashnobod tumani', nameRu: 'Яшнабадский район', nameEn: 'Yashnabad District', lat: 41.2933, lng: 69.3353 },
      { nameUz: 'Bektemir tumani', nameRu: 'Бектемирский район', nameEn: 'Bektemir District', lat: 41.2102, lng: 69.3338 },
      { nameUz: 'Yangihayot tumani', nameRu: 'Янгихаётский район', nameEn: 'Yangihayot District', lat: 41.2015, lng: 69.2012 },
    ],
  },
  {
    code: 'TOV',
    nameUz: 'Toshkent viloyati',
    nameRu: 'Ташкентская область',
    nameEn: 'Tashkent Region',
    centerLat: 41.1167,
    centerLng: 69.35,
    districts: [
      { nameUz: 'Nurafshon shahri', nameRu: 'Город Нурафшан', nameEn: 'Nurafshon City', lat: 41.0319, lng: 69.3422 },
      { nameUz: 'Chirchiq shahri', nameRu: 'Город Чирчик', nameEn: 'Chirchiq City', lat: 41.4689, lng: 69.5822 },
      { nameUz: 'Olmaliq shahri', nameRu: 'Город Алмалык', nameEn: 'Almalyk City', lat: 40.8447, lng: 69.5983 },
      { nameUz: 'Zangiota tumani', nameRu: 'Зангиатинский район', nameEn: 'Zangiota District', lat: 41.2072, lng: 69.1462 },
    ],
  },
  {
    code: 'SAM',
    nameUz: 'Samarqand viloyati',
    nameRu: 'Самаркандская область',
    nameEn: 'Samarkand Region',
    centerLat: 39.6542,
    centerLng: 66.9597,
    districts: [
      { nameUz: 'Samarqand shahri', nameRu: 'Город Самарканд', nameEn: 'Samarkand City', lat: 39.6542, lng: 66.9597 },
      { nameUz: 'Urgut tumani', nameRu: 'Ургутский район', nameEn: 'Urgut District', lat: 39.4022, lng: 67.2431 },
      { nameUz: 'Kattaqo‘rg‘on shahri', nameRu: 'Город Каттакурган', nameEn: 'Kattakurgan City', lat: 39.8989, lng: 66.2561 },
    ],
  },
  {
    code: 'BUX',
    nameUz: 'Buxoro viloyati',
    nameRu: 'Бухарская область',
    nameEn: 'Bukhara Region',
    centerLat: 39.7747,
    centerLng: 64.4286,
    districts: [
      { nameUz: 'Buxoro shahri', nameRu: 'Город Бухара', nameEn: 'Bukhara City', lat: 39.7747, lng: 64.4286 },
      { nameUz: 'Kogon shahri', nameRu: 'Город Каган', nameEn: 'Kagan City', lat: 39.7228, lng: 64.5517 },
      { nameUz: 'G‘ijduvon tumani', nameRu: 'Гиждуванский район', nameEn: 'Gijduvan District', lat: 40.1, lng: 64.6833 },
    ],
  },
  {
    code: 'FAR',
    nameUz: 'Farg‘ona viloyati',
    nameRu: 'Ферганская область',
    nameEn: 'Fergana Region',
    centerLat: 40.3842,
    centerLng: 71.7843,
    districts: [
      { nameUz: 'Farg‘ona shahri', nameRu: 'Город Фергана', nameEn: 'Fergana City', lat: 40.3842, lng: 71.7843 },
      { nameUz: 'Marg‘ilon shahri', nameRu: 'Город Маргилан', nameEn: 'Margilan City', lat: 40.4711, lng: 71.7247 },
      { nameUz: 'Qo‘qon shahri', nameRu: 'Город Коканд', nameEn: 'Kokand City', lat: 40.5286, lng: 70.9425 },
    ],
  },
  {
    code: 'AND',
    nameUz: 'Andijon viloyati',
    nameRu: 'Андижанская область',
    nameEn: 'Andijan Region',
    centerLat: 40.7821,
    centerLng: 72.3442,
    districts: [
      { nameUz: 'Andijon shahri', nameRu: 'Город Андижан', nameEn: 'Andijan City', lat: 40.7821, lng: 72.3442 },
      { nameUz: 'Asaka tumani', nameRu: 'Асакинский район', nameEn: 'Asaka District', lat: 40.6414, lng: 72.2386 },
    ],
  },
  {
    code: 'NAM',
    nameUz: 'Namangan viloyati',
    nameRu: 'Наманганская область',
    nameEn: 'Namangan Region',
    centerLat: 40.9983,
    centerLng: 71.6726,
    districts: [
      { nameUz: 'Namangan shahri', nameRu: 'Город Наманган', nameEn: 'Namangan City', lat: 40.9983, lng: 71.6726 },
      { nameUz: 'Chust tumani', nameRu: 'Чустский район', nameEn: 'Chust District', lat: 41.0031, lng: 71.2369 },
    ],
  },
  {
    code: 'QAS',
    nameUz: 'Qashqadaryo viloyati',
    nameRu: 'Кашкадарьинская область',
    nameEn: 'Kashkadarya Region',
    centerLat: 38.8606,
    centerLng: 65.7891,
    districts: [
      { nameUz: 'Qarshi shahri', nameRu: 'Город Карши', nameEn: 'Karshi City', lat: 38.8606, lng: 65.7891 },
      { nameUz: 'Shahrisabz shahri', nameRu: 'Город Шахрисабз', nameEn: 'Shakhrisabz City', lat: 39.0578, lng: 66.8342 },
    ],
  },
  {
    code: 'SUR',
    nameUz: 'Surxondaryo viloyati',
    nameRu: 'Сурхандарьинская область',
    nameEn: 'Surkhandarya Region',
    centerLat: 37.2242,
    centerLng: 67.2783,
    districts: [
      { nameUz: 'Termiz shahri', nameRu: 'Город Термез', nameEn: 'Termez City', lat: 37.2242, lng: 67.2783 },
      { nameUz: 'Denov tumani', nameRu: 'Денауский район', nameEn: 'Denov District', lat: 38.2772, lng: 67.8872 },
    ],
  },
  {
    code: 'XOR',
    nameUz: 'Xorazm viloyati',
    nameRu: 'Хорезмская область',
    nameEn: 'Khorezm Region',
    centerLat: 41.55,
    centerLng: 60.6333,
    districts: [
      { nameUz: 'Urganch shahri', nameRu: 'Город Ургенч', nameEn: 'Urgench City', lat: 41.55, lng: 60.6333 },
      { nameUz: 'Xiva shahri', nameRu: 'Город Хива', nameEn: 'Khiva City', lat: 41.3783, lng: 60.3639 },
    ],
  },
  {
    code: 'NAV',
    nameUz: 'Navoiy viloyati',
    nameRu: 'Навоийская область',
    nameEn: 'Navoi Region',
    centerLat: 40.0844,
    centerLng: 65.3792,
    districts: [
      { nameUz: 'Navoiy shahri', nameRu: 'Город Навои', nameEn: 'Navoi City', lat: 40.0844, lng: 65.3792 },
      { nameUz: 'Zarafshon shahri', nameRu: 'Город Зарафшан', nameEn: 'Zarafshan City', lat: 41.5719, lng: 64.1989 },
    ],
  },
  {
    code: 'JIZ',
    nameUz: 'Jizzax viloyati',
    nameRu: 'Джизакская область',
    nameEn: 'Jizzakh Region',
    centerLat: 40.1158,
    centerLng: 67.8422,
    districts: [
      { nameUz: 'Jizzax shahri', nameRu: 'Город Джизак', nameEn: 'Jizzakh City', lat: 40.1158, lng: 67.8422 },
      { nameUz: 'Zomin tumani', nameRu: 'Зааминский район', nameEn: 'Zaamin District', lat: 39.9608, lng: 68.3958 },
    ],
  },
  {
    code: 'SIR',
    nameUz: 'Sirdaryo viloyati',
    nameRu: 'Сырдарьинская область',
    nameEn: 'Sirdarya Region',
    centerLat: 40.4897,
    centerLng: 68.7842,
    districts: [
      { nameUz: 'Guliston shahri', nameRu: 'Город Гулистан', nameEn: 'Gulistan City', lat: 40.4897, lng: 68.7842 },
      { nameUz: 'Yangiyer shahri', nameRu: 'Город Янгиер', nameEn: 'Yangiyer City', lat: 40.275, lng: 68.8225 },
    ],
  },
  {
    code: 'QOR',
    nameUz: 'Qoraqalpog‘iston Respublikasi',
    nameRu: 'Республика Каракалпакстан',
    nameEn: 'Republic of Karakalpakstan',
    centerLat: 42.4531,
    centerLng: 59.6103,
    districts: [
      { nameUz: 'Nukus shahri', nameRu: 'Город Нукус', nameEn: 'Nukus City', lat: 42.4531, lng: 59.6103 },
      { nameUz: 'Xo‘jayli tumani', nameRu: 'Ходжейлийский район', nameEn: 'Khojeyli District', lat: 42.4004, lng: 59.4494 },
    ],
  },
];

let seedPromise: Promise<void> | null = null;

export async function ensureSeedReferenceData(): Promise<void> {
  if (seedPromise) {
    return seedPromise;
  }

  seedPromise = (async () => {
    try {
      for (const r of ROLE_SEEDS) {
        await db
          .insert(roles)
          .values(r)
          .onConflictDoUpdate({
            target: roles.slug,
            set: {
              nameUz: r.nameUz,
              nameRu: r.nameRu,
              nameEn: r.nameEn,
              description: r.description,
            },
          });
      }

      for (const c of CATEGORY_SEEDS) {
        await db
          .insert(categories)
          .values(c)
          .onConflictDoNothing({ target: categories.slug });
      }

      for (const reg of REGION_SEEDS) {
        const [insertedRegion] = await db
          .insert(regions)
          .values({
            code: reg.code,
            nameUz: reg.nameUz,
            nameRu: reg.nameRu,
            nameEn: reg.nameEn,
            centerLat: reg.centerLat,
            centerLng: reg.centerLng,
          })
          .onConflictDoUpdate({
            target: regions.code,
            set: {
              nameUz: reg.nameUz,
              nameRu: reg.nameRu,
              nameEn: reg.nameEn,
              centerLat: reg.centerLat,
              centerLng: reg.centerLng,
            },
          })
          .returning();

        if (insertedRegion) {
          for (const d of reg.districts) {
            await db
              .insert(districts)
              .values({
                regionId: insertedRegion.id,
                nameUz: d.nameUz,
                nameRu: d.nameRu,
                nameEn: d.nameEn,
                centerLat: d.lat,
                centerLng: d.lng,
              })
              .onConflictDoNothing({
                target: [districts.regionId, districts.nameUz],
              });
          }
        }
      }

      // Seed official municipal service organizations linked to regions if none exist yet
      const existingOrgs = await db.select({ count: sql<number>`count(*)::int` }).from(organizations);
      if ((existingOrgs[0]?.count ?? 0) === 0) {
        const [tashkent] = await db.select().from(regions).where(eq(regions.code, 'TAS'));
        const [samarkand] = await db.select().from(regions).where(eq(regions.code, 'SAM'));
        if (tashkent) {
          await db
            .insert(organizations)
            .values([
              {
                name: 'Maxsustrans DUK',
                slug: 'maxsustrans-duk',
                description: 'Toshkent shahrida maishiy chiqindilarni yig‘ish, tashish va saralash xizmati.',
                email: 'dispatch@maxsustrans.uz',
                phone: '+998 71 247 00 11',
                regionId: tashkent.id,
                serviceCategorySlugs: ['illegal-dumping', 'overflowing-bins'],
              },
              {
                name: 'Toshshaharnur DUK',
                slug: 'toshshaharnur-duk',
                description: 'Ko‘cha yoritish tarmoqlarini ta’mirlash va modernizatsiya qilish korxonasi.',
                email: 'info@toshshaharnur.uz',
                phone: '+998 71 233 44 55',
                regionId: tashkent.id,
                serviceCategorySlugs: ['broken-streetlights'],
              },
              {
                name: 'Toshkent shahar suv ta’minoti',
                slug: 'toshkent-suv-taminoti',
                description: 'Ichimlik suvi va kanalizatsiya tarmoqlariga xizmat ko‘rsatish boshqarmasi.',
                email: 'call@toshsuv.uz',
                phone: '+998 71 255 12 54',
                regionId: tashkent.id,
                serviceCategorySlugs: ['water-supply', 'sewage-issues'],
              },
              {
                name: 'Shahar obodonlashtirish va yo‘l xo‘jaligi',
                slug: 'shahar-obodonlashtirish',
                description: 'Ichki yo‘llar, trotuarlar va jamoat hududlarini ta’mirlash xizmati.',
                email: 'office@obodon.uz',
                phone: '+998 71 210 08 09',
                regionId: tashkent.id,
                serviceCategorySlugs: ['damaged-roads', 'public-area-damage', 'other-infrastructure'],
              },
              {
                name: 'Hududiy ekologiya inspeksiyasi',
                slug: 'ekologiya-inspeksiyasi',
                description: 'Atmosfera havosi va atrof-muhit muhofazasi bo‘yicha nazorat boshqarmasi.',
                email: 'eco@ekonazorat.uz',
                phone: '+998 71 207 07 70',
                regionId: tashkent.id,
                serviceCategorySlugs: ['air-pollution', 'illegal-dumping'],
              },
            ])
            .onConflictDoNothing({ target: organizations.slug });
        }
        if (samarkand) {
          await db
            .insert(organizations)
            .values({
              name: 'Samarqand Toza Hudud DUK',
              slug: 'samarqand-toza-hudud',
              description: 'Samarqand viloyati bo‘yicha sanitar tozalash va obodonlashtirish xizmati.',
              email: 'info@samtozahudud.uz',
              phone: '+998 66 231 11 22',
              regionId: samarkand.id,
              serviceCategorySlugs: ['illegal-dumping', 'overflowing-bins', 'public-area-damage'],
            })
            .onConflictDoNothing({ target: organizations.slug });
        }
      }

      // Default platform settings
      const defaultSettings = [
        { key: 'moderation_auto_triage', value: { enabled: true } },
        { key: 'duplicate_radius_meters', value: { meters: 150 } },
        { key: 'default_sla_hours', value: { hours: 72 } },
      ];
      for (const s of defaultSettings) {
        await db
          .insert(platformSettings)
          .values(s)
          .onConflictDoNothing({ target: platformSettings.key });
      }
    } catch (error) {
      seedPromise = null;
      console.error('Reference data seed error:', error);
      throw error;
    }
  })();

  return seedPromise;
}
