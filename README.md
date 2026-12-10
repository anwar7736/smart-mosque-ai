# Smart MosqueAI

Smart MosqueAI is a multi-tenant mosque management application. The repository keeps the existing `frontend/` and `backend/` layout; the frontend is Next.js and the API is NestJS with Prisma and PostgreSQL (Neon-ready).

## Requirements

- Node.js 20.9 or later
- A Neon PostgreSQL database
- npm

## Backend setup

In PowerShell:

```powershell
Set-Location backend
Copy-Item .env.example .env
```

Set the Neon pooled connection string in `DATABASE_URL` and its direct connection string in `DIRECT_URL`. Also configure:

- `JWT_SECRET`: a random secret of at least 32 characters
- `APP_ENCRYPTION_KEY`: 32 random bytes encoded as 64 hexadecimal characters
- `PLATFORM_ADMIN_EMAIL` and `PLATFORM_ADMIN_PASSWORD`: initial platform administrator credentials (password must be at least 12 characters)
- `GEMINI_API_KEY`: optional; enables AI assistant responses
- `API_PUBLIC_URL` and `FRONTEND_URL`: public callback and browser URLs in deployed environments
- `PG_DUMP_PATH`, `BACKUP_DIRECTORY`, and `UPLOADS_DIRECTORY`: PostgreSQL client executable, private backup storage, and the directory containing uploaded files

Generate random secrets with Node.js:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Install dependencies, create the database schema, and seed the platform administrator:

```powershell
npm install
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
npm run start:dev
```

The API listens on `http://localhost:4000`; health check: `http://localhost:4000/api/health`.

## Frontend setup

In a second PowerShell window:

```powershell
Set-Location frontend
Copy-Item .env.example .env.local
```

Set `NEXTAUTH_SECRET` to a separate random secret. `API_BACKEND_URL` should point to the NestJS API and end with `/api/` (the example is configured for local development).

```powershell
npm install
npm run dev
```

Open `http://localhost:3001`. The platform administrator signs in at `/platform/login`, creates a mosque workspace and its first mosque administrator, then the mosque team signs in at `/login`.

## Database deployment

Use `npm run prisma:migrate` for local development migrations. For an already-reviewed migration in production, run `npm run prisma:deploy` after setting production Neon environment variables. Do not commit `.env` files or real gateway credentials.

## Mosque features

- Public mosque directory, optional browser geolocation, mosque profiles, QR links, prayer schedules, and Google Maps directions links (no Maps API key required)
- Mosque workspaces with tenant-scoped permissions for members, donations, expenses, assets, events, volunteers, and prayer schedules
- Donation records and reports; SSLCommerz credentials are configured per mosque and encrypted at rest
- AI assistant drafts for supported updates, with permission checks, explicit confirmation, and audit records

Online payments require the mosque's own SSLCommerz merchant credentials and publicly reachable HTTPS callback URLs. AI features require a Gemini API key. External integrations are not enabled until their credentials are configured.

Platform administrators can create, download, search, sort, and delete ZIP backups from `/platform/backups`. Each archive contains `databases/database.sql`, `files/`, a manifest, and restore notes. Install PostgreSQL client tools (`pg_dump`) on the API host first. Backups are stored on the configured server filesystem; download copies to a separate location because local backups are lost if that server or its disk is lost. Uploaded files are taken from `UPLOADS_DIRECTORY` (default `backend/uploads`); the current application does not yet accept local file uploads.
