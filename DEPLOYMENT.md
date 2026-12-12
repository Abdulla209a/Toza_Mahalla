# TozaMahalla — Ishga tushirish va joylashtirish qo‘llanmasi

## Arxitektura
- **Frontend**: React 19 + TypeScript + Tailwind CSS v4 + Leaflet (OpenStreetMap) + Recharts
- **Backend**: Node.js + Express (`server.ts`) + Multer (xavfsiz rasm yuklash) + Zod + Rate Limiting
- **Ma’lumotlar bazasi**: Cloud SQL for PostgreSQL + Drizzle ORM (`src/db/schema.ts`)
- **Autentifikatsiya**: Firebase Authentication (Google Sign-In) + Server-verified Email/Password (`scrypt` + HMAC sessiya)

## Muhit o‘zgaruvchilari (Environment Variables)
- `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` — Cloud SQL PostgreSQL ulanishi
- `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` — Drizzle schema migratsiyalari uchun
- `ADMIN_EMAILS` — Boshlang‘ich Super Administrator email ro‘yxati (vergul bilan ajratilgan)
- `SESSION_SECRET` — Ixtiyoriy sessiya imzolash kaliti

## Buyruqlar
- **Ishlab chiqish muhiti**: `npm run dev` (Express + Vite middlewares port `3000`)
- **TypeScript tekshiruvi**: `npm run lint`
- **Avtomatik testlar**: `npm test`
- **Production build**: `npm run build`
- **Production server**: `npm start`
