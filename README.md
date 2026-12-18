# HabitQuest — Personal Habit Tracker + Friends & Duo Streak Application

HabitQuest is a full-stack habit tracking application combining **independent personal streaks** and **mutual Friends & Duo Streaks** in one calm, motivating workspace.

## Core Architecture

- **Frontend (`client/`)**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Framer Motion, Recharts, `vite-plugin-pwa`, and IndexedDB offline synchronization.
- **Backend (`server/`)**: Node.js, Express.js, TypeScript, Zod validation, JWT + bcryptjs authentication.
- **Database**: PostgreSQL + Prisma ORM (`server/prisma/schema.prisma`, `server/prisma/migrations/0001_init/migration.sql`).
  - **Zero-install local PostgreSQL mode**: Set `USE_EMBEDDED_PG="true"` in `server/.env` to automatically run an embedded PostgreSQL wire-protocol server (`@electric-sql/pglite` + `@electric-sql/pglite-socket`) on `127.0.0.1:5432`—ideal when PostgreSQL isn't installed locally.
  - **Standard / Docker PostgreSQL mode**: Set `USE_EMBEDDED_PG="false"` and point `DATABASE_URL` to your PostgreSQL 16 instance (or run `docker compose up -d`).

### Independent Streak Engines
1. **Personal Streak Engine (`server/src/services/personalStreak.service.ts`)**:
   - Calculates individual habit streaks and the **Personal Overall Daily Streak**.
   - Excludes paused and archived habits, honors custom/weekly day schedules, handles timezones + custom daily reset times, and supports Personal Streak Freezes.
2. **Friends & Duo Streak Engine (`server/src/services/duoStreak.service.ts`)**:
   - Strictly separated at both the database and service levels.
   - Enforces mutual acceptance, rejects partner impersonation (`403 Forbidden`), prevents duplicate completions/rewards, honors challenge daily deadlines & timezones, and grants shared XP & coins only when **both** participants complete on the same logical day.

---

## Setup & Installation

### 1. Install Dependencies
From `D:\Projects\habitquest`:
```bash
npm install
```

### 2. Configure Environment Variables
Copy `server/.env.example` to `server/.env` (already pre-configured for local development):
```env
# Built-in local PostgreSQL wire-protocol dev server:
DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/habitquest?schema=public&connection_limit=1&sslmode=disable"
USE_EMBEDDED_PG="true"
PG_PORT=5432

# Or for Docker / External PostgreSQL:
# DATABASE_URL="postgresql://postgres:password@localhost:5432/habitquest?schema=public"
# USE_EMBEDDED_PG="false"

PORT=4000
JWT_SECRET="replace-with-strong-secret-in-production"
CLIENT_ORIGIN="http://localhost:5173"
```

### 3. Database Setup & Migrations
Generate Prisma Client:
```bash
npm run db:generate
```

If using Docker or an external PostgreSQL database (`USE_EMBEDDED_PG="false"`):
```bash
docker compose up -d
npm run db:migrate
npm run db:seed
```
*(When `USE_EMBEDDED_PG="true"`, the server automatically applies `0001_init/migration.sql` and seeds the achievements & reward shop catalog on first boot.)*

---

## Development & Build Commands

- **Run both API (`:4000`) and Web (`:5173`)**:
  ```bash
  npm run dev
  ```
- **Run Streak Engine & PostgreSQL Integration Tests** (covers all 10 mandatory streak test cases):
  ```bash
  npm test
  ```
- **Production Build (Server + Client PWA)**:
  ```bash
  npm run build
  ```

---

## Deployment Guidance

1. Provision a managed PostgreSQL 16 database (Neon, Supabase, RDS, or Railway) and set `DATABASE_URL` and `USE_EMBEDDED_PG="false"`.
2. Set a strong random `JWT_SECRET` and your production frontend origin in `CLIENT_ORIGIN`.
3. Run `npx prisma migrate deploy` and `npm run db:seed` inside `server/`.
4. Build and start the API (`npm run build --workspace=server && npm run start --workspace=server`).
5. Build the static PWA bundle (`npm run build --workspace=client`) and serve `client/dist/` behind HTTPS (required for Service Worker & Browser Notifications) with `/api` proxied to the Node/Express server.
