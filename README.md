# open-forms

A local form backend with a React dashboard, a Node.js API and PostgreSQL. Use sample data only. This development build uses Better Auth with email and password. Keep it on loopback.

## Setup

Use Node.js 22.12+ and npm. Start with a fresh PostgreSQL database or a Neon development branch.

1. Run `npm ci` at the repository root.
2. Copy `apps/api/.env.example` to `apps/api/.env` and set `DATABASE_URL`. Generate a unique `BETTER_AUTH_SECRET` with `openssl rand -hex 32` and store it in that file. For Neon use the direct connection string including its SSL parameters.
3. Copy `apps/web/.env.example` to `apps/web/.env`. The default API is `http://127.0.0.1:3000`.
4. Run `npm run db:migrate` and then `npm run dev`.
5. [Create an account](http://127.0.0.1:5173/signup) with a password of at least 12 characters. Create a form, choose a template and save it. Use the generated cURL example or the Test form tab. The inbox refreshes while open.

An optional Git-ignored `apps/api/.env.local` overrides the database URL for local development. If it also defines `LOCAL_PG_CTL` and `LOCAL_PG_DATA`, the dev scripts start the existing local PostgreSQL cluster when needed. It stays running after the web and API processes exit. No database is created automatically. To switch databases, move the override aside, run migrations against the target, then restart the app. Records stay in their original database.

## Accounts

- Use the same hostname throughout a session. Vite proxies `/api` to the Node server. The API checks a database session on each dashboard request. Sign out from Account to revoke that session.
- Sign-up is open. Email addresses are unverified. Do not use an email address alone to prove ownership.
- Forms created before accounts were added keep their public endpoints and submissions. They stay outside all dashboards until the database operator runs `npm run forms:assign -- <public-form-id> <user-id>` from the repository root. Use the `frm_...` part of the endpoint and the ID shown under Account. The command only accepts an unassigned form.
- To handle browser requests outside Vite, route `/api` to the API on the frontend origin. The server currently supports local development only.

## Data flow

- Form creation writes a form and its first schema in a single transaction. A deferred database constraint checks the active version at commit.
- A schema change creates a new version under a row lock. A stale edit returns 409. Renaming a form preserves its schema version.
- `POST /v1/f/:publicId` accepts JSON, URL-encoded or text-only multipart bodies up to 256 KiB. Valid submissions are stored with the exact schema version used for validation. Invalid fields return 422.
- The dashboard currently loads the signed-in user’s entire inbox. Add pagination and public endpoint abuse controls before public deployment. Previous browser-only demo entries are not imported.

## Checks

- `npm test` runs unit tests.
- `npm run test:db` exercises the API against the configured development database after migration. It starts an HTTP server, tests two accounts and their forms, then removes the test data.
- `npm run build` type-checks the workspaces and builds the frontend. The server runs TypeScript through tsx.

If the system resolver cannot find your Neon host, setting `NEON_DNS_FALLBACK=google` in `apps/api/.env.local` enables an optional DNS-over-HTTPS lookup on ENOTFOUND. It sends only the Neon hostname to Google Public DNS. PostgreSQL still verifies the original hostname over TLS.
