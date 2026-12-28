# open-forms

A form backend with a React dashboard, a Node.js API and PostgreSQL. Better Auth supports email and password with optional Google sign-in. Use sample data for local development.

## Run locally with Docker Compose

Install Docker with Compose. From the repository root, create a private root `.env` once. Keep it across restarts. If the file already exists, add the two values manually using separate `openssl rand -hex 32` outputs.

```sh
(umask 077; set -C; printf 'POSTGRES_PASSWORD=%s\nBETTER_AUTH_SECRET=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > .env)
docker compose up --build -d --wait
```

On macOS with Colima and standalone Compose, start Colima and use `DOCKER_CONTEXT=colima docker-compose` instead of `docker compose`. If Buildx is unavailable, the tested command is `DOCKER_CONTEXT=colima DOCKER_BUILDKIT=0 docker-compose up --build -d --wait`.

Open [open-forms](http://127.0.0.1:8080/signup) and verify a test account in [Mailpit](http://127.0.0.1:8025). The API applies migrations on startup. Use `docker compose logs api` to diagnose startup failures. Stop with `docker compose down`. The named PostgreSQL volume persists. Removing it deletes all accounts, forms and submissions.

This setup binds to loopback. Caddy serves the built frontend and proxies requests to Node in a shared network namespace. PostgreSQL and SMTP have no published ports. Mailpit captures all outbound messages, including reset links. Use sample data and keep this stack private. For a public installation see [HTTPS deployments](#https-deployments).

For optional Google sign-in, put both Google credentials in the root `.env` for Compose and register `http://127.0.0.1:8080/api/auth/callback/google`. Run `docker compose up -d` again. The npm setup below uses separate env files and a different callback port.

## Run locally with npm

Use Node.js 22.12+ and npm. Start with a fresh PostgreSQL database or a Neon development branch.

1. Run `npm ci` at the repository root.
2. Copy `apps/api/.env.example` to `apps/api/.env` and set `DATABASE_URL`. Generate a unique `BETTER_AUTH_SECRET` with `openssl rand -hex 32` and store it in that file. For Neon use the direct connection string including its SSL parameters.
3. Copy `apps/web/.env.example` to `apps/web/.env`. The default API is `http://127.0.0.1:3000`.
4. Install [Mailpit](https://mailpit.axllent.org/docs/install/) on your PATH or place its binary at `.local/mailpit`. Run `npm run mailpit` in a separate terminal.
5. Run `npm run db:migrate` and then `npm run dev`.
6. [Create an account](http://127.0.0.1:5173/signup) with a password of at least 12 characters. Open [Mailpit](http://127.0.0.1:8025), follow the link, then choose **Verify email**. Create a form, choose a template and save it. Use the generated cURL example or the Test form tab. Use **New submissions available** to refresh the inbox without losing your place while reading.

An optional Git-ignored `apps/api/.env.local` overrides the database URL for local development. If it also defines `LOCAL_PG_CTL` and `LOCAL_PG_DATA`, the dev scripts start the existing local PostgreSQL cluster when needed. It stays running after the web and API processes exit. No database is created automatically. To switch databases, move the override aside, run migrations against the target, then restart the app. Records stay in their original database.

## Accounts

- Use the same hostname throughout a session. Vite proxies `/api` to the Node server. The API checks a database session on each dashboard request. Sign out from Account to revoke that session.
- Verification is required by default, including for accounts created before verification was added. Sign in and request an email to verify an existing account. Its forms and submissions are preserved. Verification links expire after one hour.
- Use **Forgot password?** on the sign-in page. A reset link works once for 15 minutes. Changing the password revokes all sessions and sends a notification. Resend and recovery requests have a 60-second cooldown per email address and separate IP limits.
- Local SMTP defaults to Mailpit on `127.0.0.1:1025`. Its web inbox shows all local test links. Keep both ports on loopback and use test accounts only. Restarting this in-memory inbox removes old messages.
- For external delivery, configure SMTP and a permitted sender in `apps/api/.env`. Use STARTTLS on 587 or implicit TLS on 465. Links open the configured `APP_URL`. Check the API logs if delivery fails. A private installation can explicitly set `REQUIRE_EMAIL_VERIFICATION=false` to skip verification. Password recovery still requires SMTP.
- Forms created before accounts were added keep their public endpoints and submissions. They stay outside all dashboards until the database operator runs `npm run forms:assign -- <public-form-id> <user-id>` from the repository root. Use the `frm_...` part of the endpoint and the ID shown under Account. The command only accepts an unassigned form.
- For deployments outside Vite, follow the [HTTPS proxy setup](#https-deployments).

### Google sign-in

1. Create a **Web application** client in [Google Auth Platform](https://console.cloud.google.com/auth/clients). Use a separate client for each deployment. Only the basic OpenID, email and profile scopes are requested.
2. For local use, register `http://127.0.0.1:3000/api/auth/callback/google` as an authorized redirect URI. Open the app at `http://127.0.0.1:5173`. Keep the hostname identical so the browser sends the OAuth state cookie.
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `apps/api/.env` or the server secret store. Run `npm run db:migrate` and restart the API. Leaving both empty hides the Google controls and disables the routes. A partial pair fails startup.
4. Each email uses one method. **Continue with Google** creates a Google account on first use and signs it in on later visits. Password accounts use email and password. Google accounts cannot add a password through recovery. Keep Google enabled while there are Google users.

Duplicate signup and wrong-method errors reveal whether an email is registered. Recovery responses stay generic. The migration refuses to proceed if a previous installation has multiple sign-in methods for one user. Resolve those accounts with their owners before upgrading.

### HTTPS deployments

Run the dashboard and API behind one HTTPS origin. For example, set `APP_URL` and `BETTER_AUTH_URL` to `https://forms.example.org` without a trailing slash. Set `VITE_API_URL` to this origin before building the web app. Register `https://forms.example.org/api/auth/callback/google` with that installation’s Google client. Self-hosters supply their own keys or leave Google disabled.

Serve `apps/web/dist` with an SPA fallback. Proxy `/api/*` and `/v1/*` to the loopback Node process on the same host. Preserve the public Host, cookies, and query strings. Overwrite X-Real-IP with the actual client IP and strip untrusted forwarding headers. Never expose the backend directly. Avoid logging callback query strings. Set `NODE_ENV=production`, use a unique Better Auth secret, and configure SMTP for real mail. Run migrations before starting with `npm start -w apps/api`.

## Data flow

- Form creation writes a form and its first schema in a single transaction. A deferred database constraint checks the active version at commit.
- A schema change creates a new version under a row lock. A stale edit returns 409. Renaming a form preserves its schema version.
- `POST /v1/f/:publicId` accepts JSON, URL-encoded or text-only multipart bodies up to 256 KiB. Valid submissions are stored with the exact schema version used for validation. Invalid fields return 422.

## Pagination and downloads

- `GET /api/dashboard` returns counts and the five most recent entries for active and paused forms. The browser supplies its time zone via `zone` for the daily count.
- `GET /api/forms` returns summaries. Use `archived=true` for archived forms. `GET /api/forms/:id` includes the schema.
- `GET /api/submissions` combines active and paused forms. `GET /api/forms/:id/submissions` includes entries for a single owned form, including an archived form.
- Lists return 25 items by default. Pass `limit` from 1 to 100 and use `nextCursor` as the next request’s `cursor` until it is null. Results are newest first, ordered by creation timestamp and ID. Search with `q` and use `unread=true` in an inbox. Restart pagination when filters change. To check for newer entries, pass the first page’s `head` as `since` with the same filters.
- Append `/export?format=csv` or `/export?format=json` to either submissions URL. Downloads apply the same search and unread filters across all pages. Each download uses one read-only repeatable-read transaction with a PostgreSQL cursor fetching 500 rows at a time. CSV columns cover all schema versions. Combined exports include the form ID and name.


## Form lifecycle

Open a form and use **Form actions** beside its title. Only the owner can send `POST /api/forms/:id/:action` requests.

| Action | Result |
| --- | --- |
| `pause` | Reject new submissions with 403 and `FORM_PAUSED`. Allow schema edits and exact retries of saved submissions. |
| `resume` | Accept submissions again at the same URL. |
| `archive` | Move an active or paused form to Archived. Return 404 on its public URL. Keep its schema, inbox and exports available. |
| `restore` | Move an archived form to paused. Resume explicitly when ready. |
| `regenerate` | Replace an active or paused form’s public URL. Send the current `expectedPublicId` in the JSON body. Update every integration after rotation. |

Pause and resume are repeatable. Invalid transitions and stale rotations return 409. The old URL returns 404 immediately after rotation, including for previously accepted keys. The new URL retains the form’s idempotency history. Submissions hold a shared row lock through commit. Lifecycle operations lock the same form for update so a transition waits for in-flight writes and subsequent submissions use the new state.

## Permanent deletion

Run `npm run db:migrate` before starting the updated API. The migration adds session-bound deletion checks and cascades account deletion through owned forms, schema versions and submissions.

- In **Archived**, open the form and choose **Delete form**. The owner must confirm the exact name. The API checks the archive timestamp under a row lock, so a restored or re-archived form needs fresh confirmation.
- **Account → Delete account** shows all forms and submissions. Download the JSON export before continuing. For a complete final snapshot, pause active forms first and wait for the download to finish.
- Verify with your password or the original Google identity. Google uses the existing callback URI with a separate state, PKCE, nonce and verified subject check. It cannot create or link an account during this flow. Google accounts require Google to be enabled for deletion.
- Type `DELETE` and confirm within five minutes. An authorization works once in its original session. Deletion revokes every session, removes the sign-in identity and active recovery records and invalidates the endpoints. It leaves the external Google account untouched. Existing downloads and database backups follow their own retention policies.

## Submission limits and retries

- The API accepts up to 20 attempts per IP and form, 60 per IP across forms, and 120 per form across IPs in a rolling 60-second window. An admitted attempt counts even if validation fails or a key is replayed. A blocked POST returns 429 with `Retry-After` in seconds. Wait at least that long before retrying.
- Local limits use the socket address. HTTPS deployments use the reverse proxy’s X-Real-IP header. Counters live in one Node process, reset on restart and are capped at 30,000 active buckets. At capacity, new buckets receive 429 until space opens.
- For each logical submission, generate a fresh random UUID and send it as `Idempotency-Key`. Reuse it with identical fields after a timeout, lost response, 429 or transient server error. The header is optional. Without it each valid POST creates a row, including plain HTML form posts.
- Keys are case-sensitive, 1–128 characters from `A-Z a-z 0-9 . _ : -`. Invalid keys return 400. Only successful submissions reserve a key. PostgreSQL keeps the key unique within the form for the lifetime of the submission.
- A retry returns the original 201 receipt and `Idempotency-Replayed: true`, even after a schema edit. Changed fields return 409. Comparison uses parsed fields before schema conversion, ignoring object key order and retaining value types and array order.

## Checks

- `npm test` runs unit tests.
- For the Chromium smoke test, run `npx playwright install chromium`, then `TEST_DATABASE_URL='postgres://user:password@127.0.0.1:5432/open_forms_test' npm run test:browser`. Use a migrated disposable local database. The script starts its own API and dashboard on port 5175, captures verification mail in memory, and deletes its test account. It checks signup, a real submission, mobile inbox, JSON export and account deletion.
- GitHub Actions runs the build, unit tests, database suite including the large inbox, and Chromium on pushes and pull requests. It uses an isolated PostgreSQL service and requires no project secrets.
- `npm run test:db` exercises the API against the configured development database after migration. It starts an HTTP server, tests two accounts and their forms, then removes the test data.
- `MAILPIT_TEST=1 npm run test:db` sends the test emails through local Mailpit, reads the captured links and removes the generated messages. The default suite captures mail in memory. Neither test mode uses external SMTP credentials.
- `LARGE_INBOX=1 npm run test:db` also checks pagination and concurrent exports with 100,000 generated entries. Use a disposable development database on `127.0.0.1`.
- `npm run build` type-checks the workspaces and builds the frontend. The server runs TypeScript through tsx.

If the system resolver cannot find your Neon host, setting `NEON_DNS_FALLBACK=google` in `apps/api/.env.local` enables an optional DNS-over-HTTPS lookup on ENOTFOUND. It sends only the Neon hostname to Google Public DNS. PostgreSQL still verifies the original hostname over TLS.
