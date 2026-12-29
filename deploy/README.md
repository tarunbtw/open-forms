# render and cloudflare pages

use one public https origin without a trailing slash. keep previews isolated from production secrets and data. the [self-hosted setup](../docs/setup.md#https-deployments) keeps node on loopback and needs no pages function or proxy secret.

1. reserve the pages hostname. use the repository root for both services and node 24. generate two independent secrets with `openssl rand -hex 32`. store values in provider settings only.
2. create a dedicated postgres database. use the direct neon connection with tls. from `apps/api`, run `node --import tsx src/db/migrate.ts` with the production `DATABASE_URL` in the environment after installing dependencies. run migrations once before each release.
3. create a render node web service using [render settings](render.env.example). build with `npm ci --omit=dev -w apps/api -w packages/shared`. start with `node --import tsx apps/api/src/index.ts`. let render set the port. use `/health` as the health check.
4. configure [pages settings](pages.env.example) for production. use `npm run build:web` and output `apps/web/dist`. keep the root `functions` directory. store `PROXY_SECRET` as an encrypted function binding. redeploy after changing settings.
5. register the public pages origin followed by `/api/auth/callback/google` for google sign-in. verify signup, email delivery, sessions, submissions and exports before opening registration.

render uses brevo over https by default. configure a verified sender, set the api key in render secrets and keep email verification enabled. [resend](../docs/setup.md#mail-providers) is also supported. test verification and recovery with real inboxes before opening registration.

## checks

- render `/health` returns 200 without touching postgres. compare the `x-open-forms-revision` header with the deployed git commit when render supplies `RENDER_GIT_COMMIT`.
- render `/ready` requires the shared secret in `x-open-forms-proxy` and returns 200 or 503 after querying the user table. keep this check internal. compose checks readiness on loopback.
- direct render api requests should return 403. pages `/api/auth/config` should return the public origin. pages forwards only `/api/*` and `/v1/*`, replaces client ip headers and passes redirects back to the browser.
- keep request headers, cookies, callback query strings and secrets out of logs. rotate the proxy secret on both services together.

## request logs

in production, match the response's `x-open-forms-request-id` to the json line in the api logs. group by category and status to track errors. use completed requests for duration percentiles. the timer ends when the node response closes, so it excludes time spent waking render and reaching the service. successful health probes are omitted. the request log excludes urls, headers, bodies and user identifiers.
