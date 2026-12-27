# open-forms

A local form backend with a React dashboard, a Node.js API and PostgreSQL. Use sample data only. This development build has one shared local owner and no login. Keep it on loopback.

## Setup

Use Node.js 22.12+ and npm. Start with a fresh PostgreSQL database or a Neon development branch.

1. Run `npm ci` at the repository root.
2. Copy `apps/api/.env.example` to `apps/api/.env` and set `DATABASE_URL`. For Neon use the direct connection string including its SSL parameters.
3. Copy `apps/web/.env.example` to `apps/web/.env`. The default API is `http://127.0.0.1:3000`.
4. Run `npm run db:migrate` and then `npm run dev`.
5. Open [the dashboard](http://127.0.0.1:5173/dashboard). Create a form, choose a template and save it. Use the generated cURL example or the Test form tab. The inbox refreshes while open.

An optional Git-ignored `apps/api/.env.local` overrides the database URL for local development. If it also defines `LOCAL_PG_CTL` and `LOCAL_PG_DATA`, the dev scripts start the existing local PostgreSQL cluster when needed. It stays running after the web and API processes exit. No database is created automatically. To switch databases, move the override aside, run migrations against the target, then restart the app. Records stay in their original database.

## Data flow

- Form creation writes a form and its first schema in a single transaction. A deferred database constraint checks the active version at commit.
- A schema change creates a new version under a row lock. A stale edit returns 409. Renaming a form preserves its schema version.
- `POST /v1/f/:publicId` accepts JSON, URL-encoded or text-only multipart bodies up to 256 KiB. Valid submissions are stored with the exact schema version used for validation. Invalid fields return 422.
- The dashboard currently loads the entire local inbox. Add pagination, authentication and abuse controls before public deployment. Previous browser-only demo entries are not imported.

## Checks

- `npm test` runs unit tests.
- `npm run test:db` exercises the API against the configured development database after migration. It creates a temporary form and removes it after the suite.
- `npm run build` type-checks the workspaces and builds the frontend. The server runs TypeScript through tsx.

If the system resolver cannot find your Neon host, setting `NEON_DNS_FALLBACK=google` in `apps/api/.env.local` enables an optional DNS-over-HTTPS lookup on ENOTFOUND. It sends only the Neon hostname to Google Public DNS. PostgreSQL still verifies the original hostname over TLS.
