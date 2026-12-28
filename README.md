# open-forms

an open-source backend for html forms. define a schema, copy the endpoint into your form and read replies in a private inbox. run it on your own infrastructure with node.js and postgresql.

[quick start](#run-locally-with-docker-compose) · [self-hosting checklist](SECURITY.md) · [api behavior](docs/behavior.md) · [mit license](LICENSE)

## how it works

1. create a form in the dashboard. choose the waitlist template for one required email field.
2. replace the example action with the exact url from the endpoint tab.
3. submit the form, open the inbox and export replies as csv or json.

```html
<form method="post" action="https://forms.example.org/v1/f/your-form-id">
  <input type="email" name="email" required>
  <button type="submit">join the waitlist</button>
</form>
```

a plain html submission opens the json receipt. use the fetch example in the dashboard to stay on the same page. the public url accepts writes from anyone who knows it. never put credentials in the form.

## before collecting real data

the included compose setup is for private testing. **anyone who can read mailpit can use account recovery links.** keep it off public networks. use synthetic data while testing.

- submissions are stored as readable json. the operator controls hosting, storage encryption, database access, logs and backups.
- replies have no automatic expiry. archiving keeps the data. the dashboard deletes whole forms or accounts, not individual replies. plan how to handle individual requests before collecting personal data.
- signup is open. protect private installations at the proxy. postgresql enforces shared request limits. [account and email quotas](docs/behavior.md#resource-limits) are optional for self-hosting.
- the project makes no claim of regulatory compliance, certification or guaranteed data residency. read [security and privacy responsibilities](SECURITY.md) before going live.

## run locally with docker compose

install docker with compose. from the repository root, create a private root `.env` once. keep it across restarts. if the file already exists, add the two values manually using separate `openssl rand -hex 32` outputs.

```sh
(umask 077; set -C; printf 'POSTGRES_PASSWORD=%s\nBETTER_AUTH_SECRET=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > .env)
docker compose up --build -d --wait
```

on macos with colima and standalone compose, start colima and use `DOCKER_CONTEXT=colima docker-compose` instead of `docker compose`. if buildx is unavailable, the tested command is `DOCKER_CONTEXT=colima DOCKER_BUILDKIT=0 docker-compose up --build -d --wait`.

open [open-forms](http://127.0.0.1:8080/signup) and verify a test account in [mailpit](http://127.0.0.1:8025). the api applies migrations on startup. use `docker compose logs api` to diagnose startup failures. stop with `docker compose down`. the named postgresql volume persists. removing it deletes all accounts, forms and submissions.

this setup binds to loopback. caddy serves the built frontend and proxies requests to node in a shared network namespace. postgresql and smtp have no published ports. by default, mailpit captures all outbound messages, including reset links. use sample data and keep this stack private. for a public installation see [https deployments](#https-deployments).

for optional google sign-in, put both google credentials in the root `.env` for compose and register `http://127.0.0.1:8080/api/auth/callback/google`. run `docker compose up -d` again. the npm setup below uses separate env files and a different callback port.

## run locally with npm

use node.js 22.12+ and npm. start with a fresh postgresql database or a neon development branch.

1. run `npm ci` at the repository root.
2. copy `apps/api/.env.example` to `apps/api/.env` and set `DATABASE_URL`. generate a unique `BETTER_AUTH_SECRET` with `openssl rand -hex 32` and store it in that file. for neon use the direct connection string including its ssl parameters.
3. copy `apps/web/.env.example` to `apps/web/.env`. the default api is `http://127.0.0.1:3000`.
4. install [mailpit](https://mailpit.axllent.org/docs/install/) on your `PATH` or place its binary at `.local/mailpit`. run `npm run mailpit` in a separate terminal.
5. run `npm run db:migrate` and then `npm run dev`.
6. [create an account](http://127.0.0.1:5173/signup) with a password of at least 12 characters. open [mailpit](http://127.0.0.1:8025), follow the link, then choose **verify email**. create a form, choose a template and save it. use the generated curl example or the test form tab. use **new submissions available** to refresh the inbox without losing your place while reading.

an optional git-ignored `apps/api/.env.local` overrides the database url for local development. if it also defines `LOCAL_PG_CTL` and `LOCAL_PG_DATA`, the dev scripts start the existing local postgresql cluster when needed. it stays running after the web and api processes exit. no database is created automatically. to switch databases, move the override aside, run migrations against the target, then restart the app. records stay in their original database.

## accounts

- use the same hostname throughout a session. vite proxies `/api` to the node server. the api checks a database session on each dashboard request. sign out from account to revoke that session.
- verification is required by default, including for accounts created before verification was added. sign in and request an email to verify an existing account. its forms and submissions are preserved. verification links expire after one hour.
- use **forgot password?** on the sign-in page. a reset link works once for 15 minutes. changing the password revokes all sessions and sends a notification. resend and recovery requests have a 60-second cooldown per email address and separate ip limits.
- local smtp defaults to mailpit on `127.0.0.1:1025`. its web inbox shows all local test links. keep both ports on loopback and use test accounts only. restarting this in-memory inbox removes old messages.
- a private node installation can set `REQUIRE_EMAIL_VERIFICATION=false`. password recovery still requires delivery.
- forms created before accounts were added keep their public endpoints and submissions. they stay outside all dashboards until the database operator runs `npm run forms:assign -- <public-form-id> <user-id>` from the repository root. use the `frm_...` part of the endpoint and the id shown under account. the command only accepts an unassigned form.
- for deployments outside vite, follow the [https proxy setup](#https-deployments).

### mail providers

set these in `apps/api/.env` for node, or the root `.env` for compose. restart the api after changing the settings. compose uses local links and is intended for testing.

| `EMAIL_PROVIDER` | settings |
|---|---|
| `smtp` (self-hosted default) | mailpit by default. for remote delivery set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` and `SMTP_PASS`. use `SMTP_SECURE=false` for starttls on 587 or `true` for implicit tls on 465. |
| `brevo` (render default) | set `BREVO_API_KEY` and verify the sender in brevo. |
| `resend` | set `RESEND_API_KEY` and use a sender on a verified domain. |

set `EMAIL_FROM` to a single address or `"open-forms <mail@example.org>"`. links use `APP_URL`. supplying an api key alone leaves local delivery on smtp. keep provider credentials server-side. disable click tracking for authentication links. check provider delivery logs if a message is missing. failed sends count toward the mail budget and are never retried automatically.

### google sign-in

1. create a **web application** client in [google auth platform](https://console.cloud.google.com/auth/clients). use a separate client for each deployment. only the basic openid, email and profile scopes are requested.
2. for local use, register `http://127.0.0.1:3000/api/auth/callback/google` as an authorized redirect uri. open the app at `http://127.0.0.1:5173`. keep the hostname identical so the browser sends the oauth state cookie.
3. set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `apps/api/.env` or the server secret store. run `npm run db:migrate` and restart the api. leaving both empty hides the google controls and disables the routes. a partial pair fails startup.
4. each email uses one method. **continue with google** creates a google account on first use and signs it in on later visits. password accounts use email and password. google accounts cannot add a password through recovery. keep google enabled while there are google users.

duplicate signup and wrong-method errors reveal whether an email is registered. recovery responses stay generic. the migration refuses to proceed if a previous installation has multiple sign-in methods for one user. resolve those accounts with their owners before upgrading.

## https deployments

see [render and cloudflare pages](deploy/README.md) for the hosted setup. the following steps use the default self-hosted mode.

run the dashboard and api behind one https origin. for example, set `APP_URL` and `BETTER_AUTH_URL` to `https://forms.example.org` without a trailing slash. set `VITE_API_URL` to this origin before building the web app. register `https://forms.example.org/api/auth/callback/google` with that installation’s google client. self-hosters supply their own keys or leave google disabled.

serve `apps/web/dist` with an spa fallback. proxy `/api/*` and `/v1/*` to the loopback node process on the same host. preserve the public `Host`, cookies, and query strings. overwrite `X-Real-IP` with the actual client ip and strip untrusted forwarding headers. never expose the backend directly. avoid logging callback query strings. set `NODE_ENV=production`, use a unique better auth secret, and configure a [mail provider](#mail-providers). run migrations before starting with `npm start -w apps/api`.

### public notices

the footer links to `/about`, `/terms`, `/privacy`, `/security` and `/license`. the default text describes the software. review and adapt [the pages](apps/web/src/pages/Project.tsx) for the actual service and applicable law.

set these public build values in `apps/web/.env` for npm or the root `.env` for compose. never put secrets in `VITE_*` values.

| setting | what to provide |
| --- | --- |
| `VITE_OPERATOR_NAME` | the person or organization running this installation |
| `VITE_CONTACT_EMAIL` | a monitored address for privacy and security requests |
| `VITE_PRIVACY_DETAILS` | actual providers, storage regions, purposes, retention periods and any relevant transfers |

rebuild with `npm run build:web` or `docker compose up --build -d --wait`. check the rendered notices, update their dates when the policy changes and keep a copy of previous versions. the form owner should also inform respondents where they submit the form.

## checks

- `npm test` runs unit tests.
- for the chromium smoke test, run `npx playwright install chromium`, then `TEST_DATABASE_URL='postgres://user:password@127.0.0.1:5432/open_forms_test' npm run test:browser`. use a migrated disposable local database. the script starts its own api and dashboard on port 5175, captures verification mail in memory, and deletes its test account. it checks signup, a real submission, mobile inbox, json export and account deletion.
- github actions runs the build, unit tests, database suite including the large inbox, and chromium on pushes and pull requests. it uses an isolated postgresql service and requires no project secrets.
- `npm run test:db` exercises the api against the configured development database after migration. it starts an http server, tests two accounts and their forms, then removes the test data.
- `MAILPIT_TEST=1 npm run test:db` sends the test emails through local mailpit, reads the captured links and removes the generated messages. the default suite captures mail in memory. neither test mode uses external smtp credentials.
- `LARGE_INBOX=1 npm run test:db` also checks pagination and concurrent exports with 100,000 generated entries. use a disposable development database on `127.0.0.1`.
- `npm run build` type-checks the workspaces and builds the frontend. the server runs typescript through tsx.

if the system resolver cannot find your neon host, setting `NEON_DNS_FALLBACK=google` in `apps/api/.env.local` enables an optional dns-over-https lookup on `ENOTFOUND`. it sends only the neon hostname to google public dns. postgresql still verifies the original hostname over tls.


## repository

| path | purpose |
| --- | --- |
| [apps/web](apps/web) | react dashboard, public pages, integration examples and documentation |
| [apps/api](apps/api) | node.js api, authentication, ingestion, exports and drizzle migrations |
| [packages/shared](packages/shared) | schema definitions and validation shared by the browser and server |
| [scripts](scripts) | mailpit and browser checks |

## license

[mit](LICENSE). keep the copyright and permission notice when redistributing the software. third-party packages and [bundled fonts](apps/web/public/font-licenses.txt) retain their own licenses.
