# open-forms

a self-hostable form backend for html and react. define a schema, point your form at a public endpoint, and review submissions in a private inbox.

[live demo](https://open-forms.pages.dev) · [documentation](https://open-forms.pages.dev/docs) · [react package](https://www.npmjs.com/package/open-forms-react) · [self-hosting](docs/setup.md) · [mit license](LICENSE)

## features

- validate json, url-encoded and multipart text submissions against a versioned schema.
- search replies, filter unread messages and stream csv or json exports.
- pause, resume or archive forms. rotate an endpoint without losing previous submissions.
- sign in with google or email and password. email accounts support verification and password recovery.

## quick start

create a form using the **waitlist** template in the [dashboard](https://open-forms.pages.dev/dashboard). copy the full url from the **endpoint** tab and replace the example url below. input names must match the schema.

the hosted demo allows one form per account and 50 new submissions per utc calendar month. the api can take time to wake up after inactivity. [self-hosted quotas](docs/behavior.md#resource-limits) are optional.

### html

```html
<form method="post" action="https://open-forms.pages.dev/v1/f/YOUR_FORM_ID">
  <label>email <input type="email" name="email" required></label>
  <button type="submit">join the waitlist</button>
</form>
```

the browser opens a json receipt with the submission id and schema version (`201`). invalid fields return `422` and are never stored.

### react

```sh
npm install open-forms-react
```

```jsx
import { OpenForm } from "open-forms-react";

export function Waitlist() {
  return (
    <OpenForm endpoint="https://open-forms.pages.dev/v1/f/YOUR_FORM_ID">
      {({ status, error }) => status === "success" ? (
        <p role="status">you’re on the list</p>
      ) : (
        <>
          <label>email <input type="email" name="email" required /></label>
          <button disabled={status === "pending"}>join the waitlist</button>
          {error && <p role="alert">{error.message}</p>}
        </>
      )}
    </OpenForm>
  );
}
```

the [react component](packages/react) submits without navigating away. if a response is lost, retrying unchanged fields reuses the original idempotency key.

## architecture

![hosted deployment showing public submissions and authenticated dashboard requests passing through cloudflare pages to the node api on render and postgres on neon](docs/architecture.svg)

the [react dashboard](apps/web) and [node.js api](apps/api) share a [typescript schema validator](packages/shared). the api uses hono, better auth and drizzle with postgresql.

- **access control** — anyone with the endpoint can submit. reading replies, exporting data and managing a form require an authenticated owner session. never put credentials in a public form.
- **schema changes** — each submission references the schema version used to validate it. editing a form preserves existing replies.
- **concurrent writes** — postgres enforces uniqueness on the form and idempotency key. identical retries return the original receipt. reusing the key with different fields returns `409`. plain html posts have no key.
- **large inboxes** — cursor pagination orders replies by timestamp and id. exports read 500 rows at a time from one consistent database snapshot.

[api behavior and rate limits](docs/behavior.md) · [hosted deployment](deploy/README.md)

## run locally

from a fresh checkout with docker compose and openssl installed, generate the local secrets once and start the stack.

```sh
(
  umask 077
  set -C
  printf 'POSTGRES_PASSWORD=%s\nBETTER_AUTH_SECRET=%s\n' \
    "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > .env
)
docker compose up --build -d --wait
```

[create an account](http://127.0.0.1:8080/signup) and open the verification link in [mailpit](http://127.0.0.1:8025). the api applies migrations on startup. `docker compose down` stops the stack and preserves the postgres volume.

keep mailpit private. it captures verification and password reset links. before collecting real data, review the [https setup](docs/setup.md#https-deployments) and [security checklist](SECURITY.md).

## testing and performance

[ci](.github/workflows/checks.yml) runs type checks, a production build, unit tests, postgres integration tests and a chromium end-to-end test. see [development setup](docs/setup.md#run-locally-with-npm) and [test commands](docs/setup.md#checks).

| test | result |
| --- | --- |
| hosted react flow | a lost response and retry produced one stored reply and one exported row |
| hosted account recovery | verification, reset and change notification delivered. the reset revoked the previous session and rejected link reuse |
| hosted smoke test | 12 of 12 warm writes succeeded, median 226 ms. initial health checks returned `502` |
| local benchmark | 1,000 writes at concurrency 5, p50 3.88 ms, p95 4.94 ms, p99 6.47 ms |

the local benchmark excludes network latency and cold starts. the hosted sample is too small to estimate p95 or p99. [test conditions and results](docs/benchmark.md)
